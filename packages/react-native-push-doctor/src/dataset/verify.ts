/**
 * Signature + structure checks for remote datasets.
 */
import { ed25519 } from '@noble/curves/ed25519.js';
import {
  compareVersions,
  SCHEMA_VERSION,
  signingPayload,
  utf8Bytes,
  type OemDataset,
} from 'android-oem-settings';
import { base64ToBytes } from './base64';

export type VerifyFailure = 'signature' | 'schema';

/** ed25519 verification of signature.value over canonical JSON. */
export function verifyDatasetSignature(
  doc: Record<string, unknown>,
  publicKeys: Readonly<Record<string, string>>
): boolean {
  const sig = doc.signature as
    { alg?: string; keyId?: string; value?: string } | undefined;
  if (!sig || sig.alg !== 'ed25519' || !sig.keyId || !sig.value) {
    return false;
  }
  const key = publicKeys[sig.keyId];
  if (!key) {
    return false;
  }
  try {
    const pub = base64ToBytes(key);
    const signature = base64ToBytes(sig.value);
    if (pub.length !== 32 || signature.length !== 64) {
      return false;
    }
    return ed25519.verify(signature, utf8Bytes(signingPayload(doc)), pub);
  } catch {
    return false;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function candidateOk(c: unknown): boolean {
  if (!isObj(c) || typeof c.id !== 'string' || typeof c.purpose !== 'string') {
    return false;
  }
  const intent = c.intent;
  if (!isObj(intent)) {
    return false;
  }
  if (!intent.action && !intent.component && !intent.launchPackage) {
    return false;
  }
  if (intent.component !== undefined) {
    const comp = intent.component;
    if (
      !isObj(comp) ||
      typeof comp.package !== 'string' ||
      typeof comp.class !== 'string'
    ) {
      return false;
    }
  }
  return (
    Array.isArray(c.sources) &&
    c.sources.length > 0 &&
    Array.isArray(c.verified)
  );
}

/**
 * Lightweight structural check (the full JSON Schema runs in CI via ajv;
 * this guards the runtime against malformed data without bundling ajv).
 */
export function isDatasetShape(doc: unknown): doc is OemDataset {
  if (!isObj(doc)) {
    return false;
  }
  if (doc.schemaVersion !== SCHEMA_VERSION) {
    return false;
  }
  if (
    typeof doc.datasetVersion !== 'string' ||
    !/^\d+\.\d+\.\d+/.test(doc.datasetVersion)
  ) {
    return false;
  }
  if (
    !isObj(doc.makers) ||
    !isObj(doc.aosp) ||
    !Array.isArray(doc.aosp.candidates)
  ) {
    return false;
  }
  for (const m of Object.values(doc.makers)) {
    if (
      !isObj(m) ||
      !isObj(m.aliases) ||
      !Array.isArray(m.aliases.brands) ||
      !Array.isArray(m.aliases.manufacturers) ||
      typeof m.aggressiveness !== 'number' ||
      !Array.isArray(m.candidates) ||
      !m.candidates.every(candidateOk)
    ) {
      return false;
    }
  }
  return doc.aosp.candidates.every(candidateOk);
}

/** Semver-ish compare on "x.y.z" (pre-release suffix ignored). */
export function compareDatasetVersions(a: string, b: string): number {
  return compareVersions(a.split('-')[0] ?? a, b.split('-')[0] ?? b);
}
