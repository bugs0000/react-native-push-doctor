/**
 * Signed policy refresh (`--update-policy`). Same signing scheme as the
 * android-oem-settings dataset (CONTRACT.md §6): the document carries
 * `signature: { alg: "ed25519", keyId, value }`, and the signed bytes are the
 * UTF-8 of canonicalJson(document without "signature").
 * Disabled unless a trusted public key is configured. Node's built-in crypto
 * only: zero dependencies.
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';
import * as path from 'path';
import {
  assertPolicy,
  compareVersion,
  defaultCacheDir,
  type PolicyData,
} from './policy';

const BUNDLED_KEYS: Record<string, string> = require('./publicKeys.json');

export const DEFAULT_POLICY_URL =
  'https://github.com/farisbasha/react-native-push-doctor/releases/latest/download/push-doctor-policy.json';

export interface PolicySignature {
  alg: 'ed25519';
  keyId: string;
  value: string;
}

/** Identical to android-oem-settings/src/canonical.ts (frozen contract). */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value))
      throw new TypeError('canonicalJson: non-finite number');
    const s = JSON.stringify(value);
    if (s === undefined)
      throw new TypeError('canonicalJson: unsupported value');
    return s;
  }
  if (Array.isArray(value))
    return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function signingPayload(doc: Record<string, unknown>): Buffer {
  const { signature: _s, ...rest } = doc;
  return Buffer.from(canonicalJson(rest), 'utf8');
}

const SPKI_ED25519_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function publicKeyFromRaw(b64: string): crypto.KeyObject {
  const raw = Buffer.from(b64, 'base64');
  if (raw.length !== 32)
    throw new Error('ed25519 public key must be 32 raw bytes (base64)');
  return crypto.createPublicKey({
    key: Buffer.concat([SPKI_ED25519_PREFIX, raw]),
    format: 'der',
    type: 'spki',
  });
}

export function trustedKeys(
  extra?: Record<string, string>
): Record<string, string> {
  return { ...BUNDLED_KEYS, ...(extra ?? {}) };
}

export function verifyPolicyDocument(
  doc: Record<string, unknown>,
  keys: Record<string, string>,
  now: Date = new Date()
): PolicyData {
  const sig = doc.signature as PolicySignature | undefined;
  if (
    !sig ||
    sig.alg !== 'ed25519' ||
    typeof sig.keyId !== 'string' ||
    typeof sig.value !== 'string'
  ) {
    throw new Error(
      'Policy document is not signed (signature { alg: "ed25519", keyId, value } expected)'
    );
  }
  const key = keys[sig.keyId];
  if (!key) throw new Error(`Unknown signing key "${sig.keyId}"`);
  const ok = crypto.verify(
    null,
    signingPayload(doc),
    publicKeyFromRaw(key),
    Buffer.from(sig.value, 'base64')
  );
  if (!ok) throw new Error('Policy signature is invalid');
  const { signature: _s, ...data } = doc;
  assertPolicy(data as unknown as PolicyData);
  // Optional expiry (signed, so it cannot be stripped): stops replay of an old signed
  // document after the owner has published a fix. Same rule as the runtime dataset (see the runtime dataset's expiresAt check).
  if (data.expiresAt !== undefined) {
    const t =
      typeof data.expiresAt === 'string' ? Date.parse(data.expiresAt) : NaN;
    if (!Number.isFinite(t))
      throw new Error(
        `Policy expiresAt ${JSON.stringify(data.expiresAt)} is not an ISO date`
      );
    if (now.getTime() > t)
      throw new Error(`Policy document expired at ${data.expiresAt as string}`);
  }
  return data as unknown as PolicyData;
}

/** Sign a policy document (owner release step). Private key: PEM (PKCS#8). */
export function signPolicyDocument(
  doc: Record<string, unknown>,
  privateKeyPem: string,
  keyId: string
): Record<string, unknown> {
  const { signature: _s, ...rest } = doc;
  const value = crypto
    .sign(null, signingPayload(rest), crypto.createPrivateKey(privateKeyPem))
    .toString('base64');
  return { ...rest, signature: { alg: 'ed25519', keyId, value } };
}

export function generateKeyPair(): {
  privateKeyPem: string;
  publicKeyRaw: string;
} {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const der = publicKey.export({ format: 'der', type: 'spki' }) as Buffer;
  return {
    privateKeyPem: privateKey
      .export({ format: 'pem', type: 'pkcs8' })
      .toString(),
    publicKeyRaw: der.subarray(SPKI_ED25519_PREFIX.length).toString('base64'),
  };
}

export function fetchText(
  url: string,
  timeoutMs = 15000,
  redirects = 5
): Promise<string> {
  return new Promise((resolve, reject) => {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      reject(new Error(`Invalid URL ${url}`));
      return;
    }
    const local =
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1' ||
      u.hostname === '::1';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) {
      reject(
        new Error('Policy updates require https (http only for localhost)')
      );
      return;
    }
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.get(
      u,
      {
        headers: {
          'user-agent': 'react-native-push-doctor',
          'accept': 'application/json',
        },
        timeout: timeoutMs,
      },
      (res) => {
        const code = res.statusCode ?? 0;
        if (code >= 300 && code < 400 && res.headers.location) {
          res.resume();
          if (redirects <= 0) return reject(new Error('Too many redirects'));
          resolve(
            fetchText(
              new URL(res.headers.location, u).toString(),
              timeoutMs,
              redirects - 1
            )
          );
          return;
        }
        if (code !== 200) {
          res.resume();
          reject(new Error(`GET ${url} -> HTTP ${code}`));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (c: Buffer) => {
          size += c.length;
          if (size > 5 * 1024 * 1024) {
            req.destroy(new Error('Policy document too large'));
            return;
          }
          chunks.push(c);
        });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );
    req.on('timeout', () =>
      req.destroy(new Error(`Timed out fetching ${url}`))
    );
    req.on('error', reject);
  });
}

export interface UpdateResult {
  /** Mirrors the runtime DatasetRefreshOutcome vocabulary where it applies. */
  outcome:
    | 'updated'
    | 'up-to-date'
    | 'disabled'
    | 'network-error'
    | 'rejected-signature'
    | 'rejected-schema';
  version: string;
  file?: string;
  message: string;
}

export async function updatePolicy(opts: {
  url?: string;
  publicKeys?: Record<string, string>;
  cacheDir?: string;
  current: PolicyData;
  now?: Date;
}): Promise<UpdateResult> {
  const keys = trustedKeys(opts.publicKeys);
  if (!Object.keys(keys).length) {
    return {
      outcome: 'disabled',
      version: opts.current.version,
      message:
        'Signed policy updates are disabled: no trusted public key (set policy.publicKeys in the config or --policy-public-key keyId=base64).',
    };
  }
  const url = opts.url ?? DEFAULT_POLICY_URL;
  const keep = `kept policy ${opts.current.version}`;
  let text: string;
  try {
    text = await fetchText(url);
  } catch (e) {
    return {
      outcome: 'network-error',
      version: opts.current.version,
      message: `Policy update failed (${(e as Error).message}); ${keep}.`,
    };
  }
  let doc: Record<string, unknown>;
  try {
    doc = JSON.parse(text);
    if (!doc || typeof doc !== 'object' || Array.isArray(doc))
      throw new Error('not an object');
  } catch {
    return {
      outcome: 'rejected-schema',
      version: opts.current.version,
      message: `Policy update rejected: ${url} did not return a JSON object; ${keep}.`,
    };
  }
  let data: PolicyData;
  try {
    data = verifyPolicyDocument(doc, keys, opts.now);
  } catch (e) {
    const msg = (e as Error).message;
    const outcome = /signature|signed|signing key/i.test(msg)
      ? 'rejected-signature'
      : 'rejected-schema';
    return {
      outcome,
      version: opts.current.version,
      message: `Policy update rejected: ${msg}; ${keep}.`,
    };
  }
  if (compareVersion(data.version, opts.current.version) <= 0) {
    return {
      outcome: 'up-to-date',
      version: opts.current.version,
      message: `Policy ${opts.current.version} is current (remote ${data.version}).`,
    };
  }
  const dir = opts.cacheDir ?? defaultCacheDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'policy.json');
  // Keep the signature: the cached copy is re-verified on every load.
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  return {
    outcome: 'updated',
    version: data.version,
    file,
    message: `Policy updated to ${data.version} (${file}).`,
  };
}
