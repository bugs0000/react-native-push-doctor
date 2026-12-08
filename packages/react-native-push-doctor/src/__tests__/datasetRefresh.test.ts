import { generateKeyPairSync, sign } from 'node:crypto';
import { dataset as bundled, signingPayload } from 'android-oem-settings';
import {
  configureDatasetRefresh,
  ensureDataset,
  getDataset,
  refreshDataset,
} from '../dataset/store';
import { verifyDatasetSignature } from '../dataset/verify';
import { __setNativeModuleForTests } from '../native';
import { fakeNative } from './fixtures/nativeMock';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const der = publicKey.export({ type: 'spki', format: 'der' });
const PUB = Buffer.from(der.subarray(der.length - 32)).toString('base64');
const other = generateKeyPairSync('ed25519');

function signed(
  version: string,
  key = privateKey,
  keyId = 'test-key',
  extra: Record<string, unknown> = {}
) {
  const doc: Record<string, unknown> = {
    ...JSON.parse(JSON.stringify(bundled)),
    datasetVersion: version,
    ...extra,
  };
  delete doc.signature;
  const sig = sign(
    null,
    Buffer.from(signingPayload(doc), 'utf8'),
    key
  ).toString('base64');
  return { ...doc, signature: { alg: 'ed25519', keyId, value: sig } };
}

function mockFetch(body: unknown, status = 200, etag = '"v1"') {
  const f = jest.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    headers: { get: (h: string) => (h.toLowerCase() === 'etag' ? etag : null) },
  }));
  (global as unknown as { fetch: unknown }).fetch = f;
  return f;
}

const URL = 'https://example.com/dataset.signed.json';

beforeEach(() => {
  __setNativeModuleForTests(fakeNative({}));
  configureDatasetRefresh(null);
});
afterAll(() => __setNativeModuleForTests(undefined));

describe('signature verification (@noble/curves vs node:crypto)', () => {
  it('accepts a node-signed doc and rejects tampering / wrong key / unknown keyId', () => {
    const doc = signed('9.0.0');
    expect(verifyDatasetSignature(doc, { 'test-key': PUB })).toBe(true);
    expect(
      verifyDatasetSignature({ ...doc, license: 'x' }, { 'test-key': PUB })
    ).toBe(false);
    expect(
      verifyDatasetSignature(signed('9.0.0', other.privateKey), {
        'test-key': PUB,
      })
    ).toBe(false);
    expect(
      verifyDatasetSignature(signed('9.0.0', privateKey, 'nope'), {
        'test-key': PUB,
      })
    ).toBe(false);
    expect(
      verifyDatasetSignature(
        { ...doc, signature: undefined },
        { 'test-key': PUB }
      )
    ).toBe(false);
  });
});

describe('refreshDataset', () => {
  it('is OFF by default', async () => {
    const f = mockFetch({});
    expect((await refreshDataset()).outcome).toBe('disabled');
    expect(f).not.toHaveBeenCalled();
  });
  it('updates with a valid newer doc, caches it, honours interval and ETag', async () => {
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    const f = mockFetch(signed('9.0.0'));
    const r = await refreshDataset();
    expect(r).toMatchObject({
      outcome: 'updated',
      datasetVersion: '9.0.0',
      source: 'remote',
    });
    expect(getDataset().source).toBe('remote');
    expect((await refreshDataset()).outcome).toBe('skipped-interval');
    mockFetch('', 304);
    const r3 = await refreshDataset(true);
    expect(r3.outcome).toBe('not-modified');
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('rejects a bad signature', async () => {
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    mockFetch({ ...signed('9.0.0'), datasetVersion: '9.9.9' });
    expect((await refreshDataset(true)).outcome).toBe('rejected-signature');
    expect(getDataset().source).toBe('bundled');
  });
  it('rejects an expired doc (freeze/replay) but accepts one that is still valid', async () => {
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    mockFetch(
      signed('9.0.0', privateKey, 'test-key', {
        expiresAt: '2000-01-01T00:00:00Z',
      })
    );
    expect((await refreshDataset(true)).outcome).toBe('rejected-expired');
    expect(getDataset().source).toBe('bundled');
    mockFetch(
      signed('9.0.0', privateKey, 'test-key', {
        expiresAt: '2999-01-01T00:00:00Z',
      })
    );
    expect((await refreshDataset(true)).outcome).toBe('updated');
  });
  it('rejects bodies over maxBytes', async () => {
    configureDatasetRefresh({
      url: URL,
      publicKeys: { 'test-key': PUB },
      maxBytes: 100,
    });
    mockFetch(signed('9.0.0'));
    expect((await refreshDataset(true)).outcome).toBe('rejected-size');
  });
  it('rejects downgrades and equal versions', async () => {
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    mockFetch(signed(bundled.datasetVersion));
    expect((await refreshDataset(true)).outcome).toBe('rejected-downgrade');
    mockFetch(signed('0.0.1'));
    expect((await refreshDataset(true)).outcome).toBe('rejected-downgrade');
  });
  it('rejects schema problems even when signed', async () => {
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    const bad = signed('9.0.0');
    const doc: Record<string, unknown> = { ...bad, schemaVersion: 2 };
    delete doc.signature;
    const sig = sign(
      null,
      Buffer.from(signingPayload(doc)),
      privateKey
    ).toString('base64');
    mockFetch({
      ...doc,
      signature: { alg: 'ed25519', keyId: 'test-key', value: sig },
    });
    expect((await refreshDataset(true)).outcome).toBe('rejected-schema');
    mockFetch('{not json');
    expect((await refreshDataset(true)).outcome).toBe('rejected-schema');
  });
  it('no bundled keys: rejects unless app passes keys', async () => {
    configureDatasetRefresh({ url: URL });
    mockFetch(signed('9.0.0'));
    expect((await refreshDataset(true)).outcome).toBe('rejected-signature');
  });
  it('http errors / non-https', async () => {
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    mockFetch('', 500);
    expect((await refreshDataset(true)).outcome).toBe('network-error');
    configureDatasetRefresh({
      url: 'http://insecure',
      publicKeys: { 'test-key': PUB },
    });
    expect((await refreshDataset(true)).outcome).toBe('network-error');
  });
  it('cached remote doc is re-verified on load', async () => {
    const n = fakeNative({});
    __setNativeModuleForTests(n);
    n.cache.set('pushdoctor.dataset.doc', JSON.stringify(signed('9.1.0')));
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    expect((await ensureDataset()).dataset.datasetVersion).toBe('9.1.0');
    n.cache.set(
      'pushdoctor.dataset.doc',
      JSON.stringify({ ...signed('9.2.0'), datasetVersion: '9.3.0' })
    );
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    expect((await ensureDataset()).source).toBe('bundled');
  });
});

describe('R2-8 ETag of a rejected document is not kept', () => {
  it('a doc rejected for an unknown key is fetched in full again once the key is trusted', async () => {
    // Have a remote copy first, so If-None-Match would be sent.
    configureDatasetRefresh({ url: URL, publicKeys: { 'test-key': PUB } });
    mockFetch(signed('9.0.0'), 200, '"a"');
    expect((await refreshDataset(true)).outcome).toBe('updated');
    // v10 is signed by a key the app does not trust yet: rejected.
    mockFetch(signed('10.0.0', other.privateKey, 'next-key'), 200, '"b"');
    expect((await refreshDataset(true)).outcome).toBe('rejected-signature');
    // The app ships the new key; the server still serves ETag "b".
    const pub2 = (() => {
      const d = other.publicKey.export({ type: 'spki', format: 'der' });
      return Buffer.from(d.subarray(d.length - 32)).toString('base64');
    })();
    configureDatasetRefresh({
      url: URL,
      publicKeys: { 'test-key': PUB, 'next-key': pub2 },
    });
    const f = mockFetch(
      signed('10.0.0', other.privateKey, 'next-key'),
      200,
      '"b"'
    );
    await refreshDataset(true);
    const init = (
      f.mock.calls[0] as unknown as [
        string,
        { headers: Record<string, string> },
      ]
    )[1];
    expect(init.headers['If-None-Match']).not.toBe('"b"');
  });
});
