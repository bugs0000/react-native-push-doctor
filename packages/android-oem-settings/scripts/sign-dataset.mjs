#!/usr/bin/env node
/**
 * Sign a dataset for the optional remote refresh (ed25519, node:crypto).
 *
 *   node scripts/sign-dataset.mjs --key /path/outside/repo/private.pem \
 *        --key-id rn-oss-2026-12 --in data/dataset.json --out dist/dataset.signed.json
 *   node scripts/sign-dataset.mjs --generate /path/outside/repo   # new keypair
 *
 * The PRIVATE key must never be committed. Only the public key (raw 32
 * bytes, base64) goes into react-native-push-doctor/src/dataset/publicKey.ts.
 * Canonicalisation: imported from src/canonical.ts (signingPayload), never duplicated.
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Single source of truth: the runtime canonicaliser (Node >= 22.18 strips TS types).
import { canonicalJson, signingPayload } from '../src/canonical.ts';
export { canonicalJson, signingPayload };

export function rawPublicKeyBase64(publicKeyObject) {
  const der = publicKeyObject.export({ type: 'spki', format: 'der' });
  return Buffer.from(der.subarray(der.length - 32)).toString('base64');
}
export function signDocument(doc, privateKeyPem, keyId) {
  const key = createPrivateKey(privateKeyPem);
  const { signature: _s, ...rest } = doc;
  const sig = sign(null, Buffer.from(signingPayload(rest), 'utf8'), key);
  return { ...rest, signature: { alg: 'ed25519', keyId, value: sig.toString('base64') } };
}

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
if (import.meta.url === `file://${process.argv[1]}`) {
  const gen = opt('--generate');
  if (gen) {
    mkdirSync(gen, { recursive: true });
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    writeFileSync(join(gen, 'dataset-signing-private.pem'), privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    const pub = rawPublicKeyBase64(publicKey);
    writeFileSync(join(gen, 'dataset-signing-public.b64.txt'), `${pub}\n`, { mode: 0o644 });
    console.log(`keypair written to ${gen} (public key base64: ${pub})`);
    process.exit(0);
  }
  const keyPath = opt('--key');
  const keyId = opt('--key-id');
  const input = opt('--in');
  const out = opt('--out');
  if (!keyPath || !keyId || !input || !out) {
    console.error('usage: sign-dataset.mjs --key <private.pem> --key-id <id> --in <dataset.json> --out <signed.json>');
    process.exit(2);
  }
  const doc = JSON.parse(readFileSync(input, 'utf8'));
  const signed = signDocument(doc, readFileSync(keyPath, 'utf8'), keyId);
  const pub = rawPublicKeyBase64(createPublicKey(readFileSync(keyPath, 'utf8')));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(signed, null, 2)}\n`);
  console.log(`signed ${input} -> ${out} (keyId ${keyId}, public key ${pub})`);
}
