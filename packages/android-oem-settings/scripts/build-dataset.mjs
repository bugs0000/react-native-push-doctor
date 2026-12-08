#!/usr/bin/env node
/**
 * Build data/dataset.json (frozen schema) and data/guidance/guidance.json from the
 * authoring sources in dataset-src/.
 *
 *   node scripts/build-dataset.mjs            # build, resolve citations, write data/
 *   node scripts/build-dataset.mjs --check    # build in memory, fail if data/ differs
 *
 * Citations: every src(key, needle) is resolved to a pinned GitHub permalink
 * with a line number by searching the reference file for `needle`. A needle
 * that cannot be found FAILS the build (that is how copied typos are caught).
 * Reference files live outside the repo (REFS_DIR, EXT_DIR); when they are
 * missing, dataset-src/source-lines.lock.json supplies the line numbers.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AOSP } from '../dataset-src/aosp.mjs';
import { GUIDANCE } from '../dataset-src/guidance.mjs';
import { MAKERS } from '../dataset-src/makers.mjs';
import { FILES, PAGES, RETRIEVED } from '../dataset-src/refs.mjs';
import { DATASET_VERSION, GENERATED_AT } from '../dataset-src/version.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const REFS_DIR = resolve(process.env.REFS_DIR ?? join(root, '../../../refs'));
const EXT_DIR = resolve(process.env.EXT_DIR ?? join(root, '../../../.ext-refs'));
const LOCK = join(root, 'dataset-src/source-lines.lock.json');
const check = process.argv.includes('--check');

const lock = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, 'utf8')) : {};
const newLock = {};
const fileCache = new Map();
const problems = [];

function readRef(key) {
  if (fileCache.has(key)) return fileCache.get(key);
  const f = FILES[key];
  if (!f) throw new Error(`unknown source key ${key}`);
  const p = join(f.root === 'refs' ? REFS_DIR : EXT_DIR, f.local);
  const lines = existsSync(p) ? readFileSync(p, 'utf8').split('\n') : null;
  fileCache.set(key, lines);
  return lines;
}

/** Copyleft / unlicensed refs: the needle must be a bare fact (identifier), never a code snippet. */
const FACT_ONLY = /GPL|NOASSERTION|UNLICENSED/i;
const IDENTIFIER = /^[A-Za-z_$][\w$]*(\.[\w$]+)+$/;

function lineOf(key, needle, after) {
  if (FILES[key] && FACT_ONLY.test(FILES[key].license) && (!IDENTIFIER.test(needle) || (after && !IDENTIFIER.test(after)))) {
    problems.push(`${key} (${FILES[key].license}): needle must be a bare identifier, not code: ${needle}`);
  }
  const lockKey = `${key}|${after ?? ''}|${needle}`;
  const lines = readRef(key);
  if (lines) {
    let start = 0;
    if (after) {
      start = lines.findIndex((l) => l.includes(after));
      if (start < 0) {
        problems.push(`${key}: anchor not found: ${after}`);
        return null;
      }
    }
    const idx = lines.findIndex((l, i) => i >= start && l.includes(needle));
    if (idx < 0) {
      problems.push(`${key}: needle not found: ${needle}`);
      return null;
    }
    newLock[lockKey] = idx + 1;
    return idx + 1;
  }
  if (lock[lockKey]) {
    newLock[lockKey] = lock[lockKey];
    return lock[lockKey];
  }
  problems.push(`${key}: file missing and no lock entry for: ${needle}`);
  return null;
}

function resolveSource(s) {
  if (s.kind === 'page') {
    const p = PAGES[s.key];
    if (!p) throw new Error(`unknown page key ${s.key}`);
    const out = { name: p.name, url: s.anchor ? `${p.url}#${s.anchor}` : p.url, retrieved: RETRIEVED };
    if (s.note) out.note = s.note;
    return out;
  }
  const f = FILES[s.key];
  const line = lineOf(s.key, s.needle, s.after);
  const out = {
    name: f.name,
    url: `https://github.com/${f.repo}/blob/${f.sha}/${f.path}${line ? `#L${line}` : ''}`,
    retrieved: RETRIEVED,
  };
  if (s.note) out.note = s.note;
  return out;
}

function resolveCandidate(c) {
  const out = { ...c, sources: c.sources.map(resolveSource) };
  // drop duplicate citations (same url)
  const seen = new Set();
  out.sources = out.sources.filter((s) => (seen.has(s.url) ? false : (seen.add(s.url), true)));
  // stable key order for readable diffs
  const order = ['id', 'purpose', 'intent', 'opensFor', 'transparent', 'roms', 'minRom', 'maxRom', 'minSdk', 'maxSdk', 'region', 'requires', 'sources', 'verified', 'knownFailures', 'notes'];
  return Object.fromEntries(order.filter((k) => out[k] !== undefined).map((k) => [k, out[k]]));
}

/**
 * Real-device verification records (an intent actually opened on a real device) live in dataset-src/verified.json,
 * keyed by candidate id. Only scripts/verify-on-device.mjs --apply writes it.
 */
function verifiedRecords() {
  const p = join(root, 'dataset-src/verified.json');
  if (!existsSync(p)) return new Map();
  const doc = JSON.parse(readFileSync(p, 'utf8'));
  return new Map(Object.entries(doc.records ?? {}));
}

export function buildDataset() {
  const kept = verifiedRecords();
  const known = new Set();
  const withVerified = (c) => {
    known.add(c.id);
    return { ...c, verified: kept.get(c.id) ?? c.verified };
  };
  const makers = {};
  for (const [key, m] of Object.entries(MAKERS)) {
    const entry = {
      name: m.name,
      aliases: m.aliases,
      roms: m.roms,
      aggressiveness: m.aggressiveness,
    };
    if (m.aggressivenessSource) entry.aggressivenessSource = m.aggressivenessSource;
    if (m.dkmaUrl) entry.dkmaUrl = m.dkmaUrl;
    entry.candidates = m.candidates.map(resolveCandidate).map(withVerified);
    if (m.notes) entry.notes = m.notes;
    makers[key] = entry;
  }
  const doc = {
    $schema: '../schema/dataset.schema.json',
    schemaVersion: 1,
    datasetVersion: DATASET_VERSION,
    generatedAt: GENERATED_AT,
    license: 'CC-BY-4.0',
    attribution: [
      {
        name: 'dontkillmyapp.com (CC-BY-4.0)',
        url: 'https://dontkillmyapp.com/',
        retrieved: RETRIEVED,
        note: 'Aggressiveness scores (award) and vendor facts. Text used under CC BY 4.0; see data/guidance/guidance.json for which text is adapted.',
      },
      {
        name: 'getActivity/DeviceCompat (Apache-2.0)',
        url: 'https://github.com/getActivity/DeviceCompat',
        retrieved: RETRIEVED,
        note: 'ROM detection property keys and order (facts, re-expressed in src/rom.ts; see NOTICE).',
      },
      {
        name: 'Reference intent tables',
        url: 'https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/android-oem-settings#sources',
        retrieved: RETRIEVED,
        note: 'Each candidate cites its own sources with pinned permalinks. Facts only; no code copied.',
      },
    ],
    makers,
    aosp: { candidates: AOSP.map(resolveCandidate).map(withVerified) },
  };
  for (const id of kept.keys()) if (!known.has(id)) problems.push(`verified.json: record for unknown candidate id ${id}`);
  return doc;
}

export function buildGuidance(dataset) {
  return GUIDANCE(dataset);
}

const dataset = buildDataset();
const guidance = buildGuidance(dataset);

if (problems.length) {
  console.error(`✖ ${problems.length} citation problem(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}

{
  // guidance has its own schema (schema/guidance.schema.json); fail the build on drift.
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
  const gSchema = JSON.parse(readFileSync(join(root, 'schema/guidance.schema.json'), 'utf8'));
  const ok = ajv.validate(gSchema, guidance);
  if (!ok) {
    for (const e of ajv.errors) console.error(`✖ guidance ${e.instancePath} ${e.message}`);
    process.exit(1);
  }
}
const outDataset = `${JSON.stringify(dataset, null, 2)}\n`;
const outGuidance = `${JSON.stringify(guidance, null, 2)}\n`;
const outLock = `${JSON.stringify(Object.fromEntries(Object.entries(newLock).sort()), null, 2)}\n`;

if (check) {
  const cur = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '');
  const stale = [
    ['data/dataset.json', outDataset],
    ['data/guidance/guidance.json', outGuidance],
  ].filter(([p, out]) => cur(join(root, p)) !== out);
  if (stale.length) {
    console.error(`✖ stale generated files: ${stale.map(([p]) => p).join(', ')} (run node scripts/build-dataset.mjs)`);
    process.exit(1);
  }
  console.log('✔ generated data is up to date');
} else {
  writeFileSync(join(root, 'data/dataset.json'), outDataset);
  mkdirSync(join(root, 'data/guidance'), { recursive: true });
  writeFileSync(join(root, 'data/guidance/guidance.json'), outGuidance);
  writeFileSync(LOCK, outLock);
  const n = Object.values(dataset.makers).reduce((a, m) => a + m.candidates.length, 0);
  const srcCount = [...Object.values(dataset.makers).flatMap((m) => m.candidates), ...dataset.aosp.candidates].reduce((a, c) => a + c.sources.length, 0);
  console.log(
    `✔ data/dataset.json: ${Object.keys(dataset.makers).length} makers, ${n} OEM + ${dataset.aosp.candidates.length} AOSP candidates, ${srcCount} citations`
  );
  console.log(`✔ data/guidance/guidance.json: ${Object.keys(guidance.makers).length} makers`);
}
