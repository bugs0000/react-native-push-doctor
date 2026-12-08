#!/usr/bin/env node
/**
 * Build the signed remote-refresh bundle of data/dataset.json. MIT.
 *
 *   PUSH_DOCTOR_SIGNING_KEY=/path/outside/repo/private.pem \
 *   PUSH_DOCTOR_SIGNING_KEY_ID=rn-oss-2026-12 \
 *   node scripts/build-signed-bundle.mjs [--in data/dataset.json] [--out-dir dist]
 *
 * Steps: check the generated data is fresh, validate (schema + semantic
 * rules), sign with ed25519 (scripts/sign-dataset.mjs signDocument, frozen
 * canonical form), self-verify with the PUBLIC key, cross-check the payload
 * against src/canonical.ts, then write:
 *   dist/dataset.signed.json         signed document
 *   dist/dataset.signed.json.sha256  "<hex>  dataset.signed.json"
 *   dist/manifest.json               version, keyId, public key, sha256, bytes
 *
 * The private key is read ONLY from the path in PUSH_DOCTOR_SIGNING_KEY and is
 * never written, printed or copied: the private signing key must never be committed. The production key belongs to the
 * release owner; tests use the TEST-ONLY fixture in src/__tests__/fixtures.
 */
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rawPublicKeyBase64, signDocument, signingPayload } from './sign-dataset.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Pure: sign + self-verify. Returns { signed, text, sha256, publicKey }. */
export function buildBundle(doc, privateKeyPem, keyId) {
  if (!keyId || !/^[\w.-]{1,64}$/.test(keyId)) throw new Error('key id must match [\\w.-]{1,64}');
  const signed = signDocument(doc, privateKeyPem, keyId);
  const pub = createPublicKey(privateKeyPem);
  const ok = verify(null, Buffer.from(signingPayload(signed), 'utf8'), pub, Buffer.from(signed.signature.value, 'base64'));
  if (!ok) throw new Error('self-verification failed');
  const text = `${JSON.stringify(signed, null, 2)}\n`;
  const sha256 = createHash('sha256').update(text).digest('hex');
  return { signed, text, sha256, publicKey: rawPublicKeyBase64(pub) };
}

function opt(args, name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
}

async function main() {
  const args = process.argv.slice(2);
  const input = resolve(opt(args, '--in', join(root, 'data/dataset.json')));
  const outDir = resolve(opt(args, '--out-dir', join(root, 'dist')));
  const keyPath = process.env.PUSH_DOCTOR_SIGNING_KEY;
  const keyId = process.env.PUSH_DOCTOR_SIGNING_KEY_ID ?? opt(args, '--key-id');
  if (!keyPath) throw new Error('set PUSH_DOCTOR_SIGNING_KEY to the private key path (kept outside the repo)');
  if (!existsSync(keyPath)) throw new Error('PUSH_DOCTOR_SIGNING_KEY points to a missing file');
  if (resolve(keyPath).startsWith(resolve(root, '..', '..')) && !/__tests__[\\/]fixtures/.test(keyPath)) {
    throw new Error('refusing a private key inside the repository; keep it outside the repository');
  }
  if (!keyId) throw new Error('set PUSH_DOCTOR_SIGNING_KEY_ID (or --key-id)');

  if (input === join(root, 'data/dataset.json')) {
    execFileSync(process.execPath, [join(root, 'scripts/build-dataset.mjs'), '--check'], { stdio: 'inherit' });
  }
  execFileSync(process.execPath, [join(root, 'scripts/validate.mjs'), input], { stdio: 'inherit' });

  const doc = JSON.parse(readFileSync(input, 'utf8'));
  const { signed, text, sha256, publicKey } = buildBundle(doc, readFileSync(keyPath, 'utf8'), keyId);

  // Cross-check with the runtime canonicaliser (Node >= 22.18 strips TS types).
  try {
    const rt = await import('../src/canonical.ts');
    if (rt.signingPayload(signed) !== signingPayload(signed)) throw new Error('canonical mismatch between signer and runtime');
  } catch (e) {
    if (/mismatch/.test(String(e.message))) throw e;
    console.warn(`(skipped runtime canonical cross-check: ${e.message})`);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'dataset.signed.json'), text);
  writeFileSync(join(outDir, 'dataset.signed.json.sha256'), `${sha256}  dataset.signed.json\n`);
  const manifest = {
    datasetVersion: signed.datasetVersion,
    generatedAt: signed.generatedAt,
    schemaVersion: signed.schemaVersion,
    keyId,
    alg: 'ed25519',
    publicKey,
    sha256,
    bytes: Buffer.byteLength(text),
  };
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`✔ signed bundle ${signed.datasetVersion} -> ${outDir} (keyId ${keyId}, sha256 ${sha256.slice(0, 16)}…)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(`✖ ${e.message}`);
    process.exit(1);
  });
}
