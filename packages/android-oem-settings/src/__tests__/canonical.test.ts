import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { canonicalJson, signingPayload, utf8Bytes } from '../canonical';

describe('canonicalJson', () => {
  it('sorts keys recursively, no whitespace', () => {
    expect(
      canonicalJson({ b: 1, a: { d: [1, 'x', true, null], c: 'é' } })
    ).toBe('{"a":{"c":"é","d":[1,"x",true,null]},"b":1}');
  });
  it('drops undefined members', () => {
    expect(canonicalJson({ a: undefined, b: 2 })).toBe('{"b":2}');
  });
  it('rejects non-finite numbers', () => {
    expect(() => canonicalJson({ a: Infinity })).toThrow();
  });
  it('signingPayload ignores signature', () => {
    expect(signingPayload({ z: 1, signature: { value: 'x' } })).toBe('{"z":1}');
  });
});

describe('utf8Bytes', () => {
  it('matches Buffer encoding incl. surrogate pairs', () => {
    const s = 'aé€😀 Xiaomi 小米';
    expect(Buffer.from(utf8Bytes(s)).equals(Buffer.from(s, 'utf8'))).toBe(true);
  });
});

describe('node:crypto ed25519 round trip over the payload', () => {
  it('verifies and detects tampering', () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const doc = { datasetVersion: '0.2.0', makers: { a: { n: 1 } } };
    const sig = sign(null, Buffer.from(signingPayload(doc)), privateKey);
    expect(verify(null, Buffer.from(signingPayload(doc)), publicKey, sig)).toBe(
      true
    );
    const tampered = { ...doc, datasetVersion: '9.9.9' };
    expect(
      verify(null, Buffer.from(signingPayload(tampered)), publicKey, sig)
    ).toBe(false);
  });
});
