/**
 * Current dataset: bundled pinned version, optionally replaced by a newer,
 * signature-verified remote copy (OFF by default).
 */
import bundled, { type OemDataset } from 'android-oem-settings';
import type { DatasetRefreshOptions, DatasetRefreshResult } from '../contract';
import { getNative } from '../native';
import { BUNDLED_PUBLIC_KEYS } from './publicKeys';
import {
  compareDatasetVersions,
  isDatasetShape,
  verifyDatasetSignature,
} from './verify';

const CACHE_DOC = 'pushdoctor.dataset.doc';
const CACHE_META = 'pushdoctor.dataset.meta';
const DEFAULT_INTERVAL = 24 * 3600 * 1000;

interface Meta {
  etag?: string;
  checkedAt?: number;
  url?: string;
}

let current: { dataset: OemDataset; source: 'bundled' | 'remote' } = {
  dataset: bundled,
  source: 'bundled',
};
let refreshOptions: DatasetRefreshOptions | null = null;
let cacheLoaded = false;

export function getDataset(): {
  dataset: OemDataset;
  source: 'bundled' | 'remote';
} {
  return current;
}

export function getBundledDataset(): OemDataset {
  return bundled;
}

/** Turn the signed remote refresh on (options) or off (null). OFF by default. */
export function configureDatasetRefresh(
  options: DatasetRefreshOptions | null
): void {
  refreshOptions = options;
  cacheLoaded = false;
  // Start from the bundled copy; ensureDataset() re-verifies any cached copy.
  current = { dataset: bundled, source: 'bundled' };
}

function keys(): Readonly<Record<string, string>> {
  return { ...BUNDLED_PUBLIC_KEYS, ...(refreshOptions?.publicKeys ?? {}) };
}

type Check =
  | { ok: true; doc: OemDataset }
  | {
      ok: false;
      outcome:
        | 'rejected-signature'
        | 'rejected-schema'
        | 'rejected-downgrade'
        | 'rejected-expired';
      error: string;
    };

/** Full acceptance check: signature, shape, strictly newer than what we have. */
export function checkRemoteDocument(
  doc: unknown,
  publicKeys: Readonly<Record<string, string>>,
  currentVersion: string,
  now: number = Date.now()
): Check {
  if (typeof doc !== 'object' || doc === null) {
    return { ok: false, outcome: 'rejected-schema', error: 'not an object' };
  }
  if (!verifyDatasetSignature(doc as Record<string, unknown>, publicKeys)) {
    return {
      ok: false,
      outcome: 'rejected-signature',
      error: 'signature missing, unknown keyId or invalid',
    };
  }
  if (!isDatasetShape(doc)) {
    return {
      ok: false,
      outcome: 'rejected-schema',
      error: 'dataset shape / schemaVersion mismatch',
    };
  }
  if (doc.expiresAt !== undefined) {
    const exp = Date.parse(doc.expiresAt);
    if (Number.isNaN(exp) || exp <= now) {
      return {
        ok: false,
        outcome: 'rejected-expired',
        error: `dataset expired at ${doc.expiresAt}`,
      };
    }
  }
  if (compareDatasetVersions(doc.datasetVersion, currentVersion) <= 0) {
    return {
      ok: false,
      outcome: 'rejected-downgrade',
      error: `remote ${doc.datasetVersion} is not newer than ${currentVersion}`,
    };
  }
  return { ok: true, doc };
}

async function readMeta(): Promise<Meta> {
  const n = getNative();
  if (!n) {
    return {};
  }
  try {
    const raw = await n.readCache(CACHE_META);
    return raw ? (JSON.parse(raw) as Meta) : {};
  } catch {
    return {};
  }
}

async function writeMeta(meta: Meta): Promise<void> {
  const n = getNative();
  if (n) {
    await n.writeCache(CACHE_META, JSON.stringify(meta)).catch(() => undefined);
  }
}

/** Load a previously accepted remote dataset from the cache (re-verified). */
export async function ensureDataset(): Promise<{
  dataset: OemDataset;
  source: 'bundled' | 'remote';
}> {
  if (!refreshOptions || cacheLoaded) {
    return current;
  }
  cacheLoaded = true;
  const n = getNative();
  if (!n) {
    return current;
  }
  try {
    const raw = await n.readCache(CACHE_DOC);
    if (raw) {
      const check = checkRemoteDocument(
        JSON.parse(raw),
        keys(),
        bundled.datasetVersion
      );
      if (check.ok) {
        current = { dataset: check.doc, source: 'remote' };
      }
    }
  } catch {
    // corrupted cache: keep bundled
  }
  return current;
}

/**
 * Fetch the signed dataset if the interval passed. Never throws.
 * `force` ignores minIntervalMs.
 */
export async function refreshDataset(
  force = false
): Promise<DatasetRefreshResult> {
  const opts = refreshOptions;
  await ensureDataset();
  const base = () => ({
    datasetVersion: current.dataset.datasetVersion,
    source: current.source,
  });
  if (!opts || !opts.url) {
    return { outcome: 'disabled', ...base() };
  }
  if (!/^https:\/\//.test(opts.url)) {
    return {
      outcome: 'network-error',
      error: 'dataset URL must be https',
      ...base(),
    };
  }
  const meta = await readMeta();
  const interval = opts.minIntervalMs ?? DEFAULT_INTERVAL;
  if (
    !force &&
    meta.url === opts.url &&
    meta.checkedAt &&
    Date.now() - meta.checkedAt < interval
  ) {
    return { outcome: 'skipped-interval', ...base() };
  }
  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), opts.timeoutMs ?? 8000);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (meta.etag && meta.url === opts.url && current.source === 'remote') {
      headers['If-None-Match'] = meta.etag;
    }
    const res = await fetch(opts.url, {
      headers,
      signal: controller?.signal as AbortSignal | undefined,
    });
    if (res.status === 304) {
      await writeMeta({ ...meta, url: opts.url, checkedAt: Date.now() });
      return { outcome: 'not-modified', ...base() };
    }
    if (!res.ok) {
      return {
        outcome: 'network-error',
        error: `HTTP ${res.status}`,
        ...base(),
      };
    }
    const maxBytes = opts.maxBytes ?? 1024 * 1024;
    const declared = Number(res.headers.get('Content-Length') ?? '0');
    if (declared > maxBytes) {
      return {
        outcome: 'rejected-size',
        error: `Content-Length ${declared} > ${maxBytes}`,
        ...base(),
      };
    }
    const text = await res.text();
    if (text.length > maxBytes) {
      return {
        outcome: 'rejected-size',
        error: `body ${text.length} > ${maxBytes}`,
        ...base(),
      };
    }
    let doc: unknown;
    try {
      doc = JSON.parse(text);
    } catch {
      return { outcome: 'rejected-schema', error: 'invalid JSON', ...base() };
    }
    const check = checkRemoteDocument(
      doc,
      keys(),
      current.dataset.datasetVersion
    );
    // Keep the ETag only for a document we accepted: a rejected one (key not
    // trusted yet, expired) must be fetched in full again later, not 304'd.
    await writeMeta({
      url: opts.url,
      checkedAt: Date.now(),
      etag: check.ok
        ? (res.headers.get('ETag') ?? undefined)
        : meta.url === opts.url
          ? meta.etag
          : undefined,
    });
    if (!check.ok) {
      return { outcome: check.outcome, error: check.error, ...base() };
    }
    current = { dataset: check.doc, source: 'remote' };
    const n = getNative();
    if (n) {
      await n.writeCache(CACHE_DOC, text).catch(() => undefined);
    }
    return { outcome: 'updated', ...base() };
  } catch (e) {
    return {
      outcome: 'network-error',
      error: e instanceof Error ? e.message : String(e),
      ...base(),
    };
  } finally {
    clearTimeout(timer);
  }
}
