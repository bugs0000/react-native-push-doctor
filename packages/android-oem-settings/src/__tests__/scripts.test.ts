/**
 * The CLI scripts, run as real processes (they are .mjs): generator
 * freshness, validator, signed bundle round trip, verify CLI dry run.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createPublicKey, verify } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { signingPayload } from '../canonical';

const root = join(__dirname, '..', '..');
const node = (args: string[], env: Record<string, string> = {}) =>
  spawnSync(process.execPath, ['--no-warnings', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });

describe('scripts', () => {
  it('generated data is up to date with dataset-src (build --check)', () => {
    const r = node(['scripts/build-dataset.mjs', '--check']);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
  it('validate.mjs accepts data/', () => {
    expect(node(['scripts/validate.mjs']).status).toBe(0);
  });
  it('signed bundle: signs with the TEST key, verifies with the public key, matches runtime canonical form', () => {
    const out = mkdtempSync(join(tmpdir(), 'aos-bundle-'));
    const key = join(root, 'src/__tests__/fixtures/TEST-ONLY-ed25519.txt');
    const r = node(['scripts/build-signed-bundle.mjs', '--out-dir', out], {
      PUSH_DOCTOR_SIGNING_KEY: key,
      PUSH_DOCTOR_SIGNING_KEY_ID: 'test-only',
    });
    expect(r.status).toBe(0);
    const signed = JSON.parse(
      readFileSync(join(out, 'dataset.signed.json'), 'utf8')
    );
    const manifest = JSON.parse(
      readFileSync(join(out, 'manifest.json'), 'utf8')
    );
    const pubB64 = readFileSync(
      join(root, 'src/__tests__/fixtures/TEST-ONLY-ed25519.pub.txt'),
      'utf8'
    ).trim();
    expect(manifest.publicKey).toBe(pubB64);
    expect(signed.signature).toMatchObject({
      alg: 'ed25519',
      keyId: 'test-only',
    });
    // Verify with only the raw public key, over the RUNTIME canonical payload.
    const spki = Buffer.concat([
      Buffer.from('302a300506032b6570032100', 'hex'),
      Buffer.from(pubB64, 'base64'),
    ]);
    const pub = createPublicKey({ key: spki, format: 'der', type: 'spki' });
    const payload = Buffer.from(signingPayload(signed), 'utf8');
    expect(
      verify(null, payload, pub, Buffer.from(signed.signature.value, 'base64'))
    ).toBe(true);
    // Tampering breaks it.
    const tampered = { ...signed, datasetVersion: '9.9.9' };
    expect(
      verify(
        null,
        Buffer.from(signingPayload(tampered), 'utf8'),
        pub,
        Buffer.from(signed.signature.value, 'base64')
      )
    ).toBe(false);
    expect(
      readFileSync(join(out, 'dataset.signed.json.sha256'), 'utf8')
    ).toMatch(new RegExp(`^${manifest.sha256}  dataset.signed.json`));
  });
  it('signed bundle refuses to run without PUSH_DOCTOR_SIGNING_KEY', () => {
    const r = node(
      [
        'scripts/build-signed-bundle.mjs',
        '--out-dir',
        mkdtempSync(join(tmpdir(), 'aos-')),
      ],
      { PUSH_DOCTOR_SIGNING_KEY: '' }
    );
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/PUSH_DOCTOR_SIGNING_KEY/);
  });
  it('verify-on-device: dry run prints quoted adb commands and touches no device', () => {
    const r = node([
      'scripts/verify-on-device.mjs',
      '--package',
      'com.example',
      '--maker',
      'xiaomi',
      '--purpose',
      'autostart',
      '--dry-run',
    ]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(
      'adb shell am start -W -n com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity'
    );
    expect(r.stdout).toMatch(/nothing was sent to a device/);
  });
  it('verify-on-device: requires --package and refuses denied packages (flag and env)', () => {
    expect(
      node(['scripts/verify-on-device.mjs', '--maker', 'xiaomi', '--dry-run'])
        .status
    ).not.toBe(0);
    const r = node([
      'scripts/verify-on-device.mjs',
      '--package',
      'com.example.other',
      '--deny-package',
      'com.example.oth*',
      '--maker',
      'xiaomi',
      '--dry-run',
    ]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/refusing/);
    const env = node(
      [
        'scripts/verify-on-device.mjs',
        '--package',
        'com.example.other',
        '--maker',
        'xiaomi',
        '--dry-run',
      ],
      { PUSH_DOCTOR_VERIFY_DENY: 'org.none,com.example.*' }
    );
    expect(env.status).not.toBe(0);
    expect(env.stderr).toMatch(/refusing/);
    const allowed = node(
      [
        'scripts/verify-on-device.mjs',
        '--package',
        'com.example.other',
        '--maker',
        'xiaomi',
        '--dry-run',
      ],
      { PUSH_DOCTOR_VERIFY_DENY: '' }
    );
    expect(allowed.status).toBe(0);
  });
  it('the test key is not ignored by git (so CI has it) and is the only private key in the package', () => {
    const r = spawnSync(
      'git',
      ['check-ignore', '-q', 'src/__tests__/fixtures/TEST-ONLY-ed25519.txt'],
      { cwd: root }
    );
    expect(r.status).toBe(1);
    const files = execFileSync(
      'git',
      ['ls-files', '--others', '--cached', '--exclude-standard'],
      { cwd: root, encoding: 'utf8' }
    ).split('\n');
    const keys = files.filter(
      (f) =>
        f &&
        !f.includes('node_modules') &&
        new RegExp('-----BEGIN ' + 'PRIVATE KEY-----').test(
          readFileSync(join(root, f), 'utf8')
        )
    );
    expect(keys).toEqual(['src/__tests__/fixtures/TEST-ONLY-ed25519.txt']);
  });
});
