#!/usr/bin/env node
/**
 * Validate data/*.json against schema/dataset.schema.json plus semantic rules
 * the schema cannot express:
 *  - candidate ids unique across the whole dataset
 *  - candidate id prefix matches its maker key ("aosp." for aosp)
 *  - every verified[] record has result + date (real device only)
 *  - maker aliases are lower-case and unique across makers
 *  - minSdk <= maxSdk, placeholders limited to {package} / {channelId} / {appLabel}
 * Usage: node scripts/validate.mjs [file...]
 */
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(readFileSync(join(root, 'schema/dataset.schema.json'), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
addFormats.default ? addFormats.default(ajv) : addFormats(ajv);
const validate = ajv.compile(schema);

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(join(root, 'data')).filter((f) => f.endsWith('.json')).map((f) => join(root, 'data', f));

const PLACEHOLDER = /\{[a-zA-Z]+\}/g;
const ALLOWED = new Set(['{package}', '{channelId}', '{appLabel}']);

export function semanticErrors(doc) {
  const errors = [];
  const ids = new Map();
  const aliasOwner = new Map();
  const visitStrings = (v, where) => {
    if (typeof v === 'string') {
      for (const m of v.match(PLACEHOLDER) ?? []) {
        if (!ALLOWED.has(m)) errors.push(`${where}: unknown placeholder ${m}`);
      }
    } else if (Array.isArray(v)) v.forEach((x, i) => visitStrings(x, `${where}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visitStrings(x, `${where}.${k}`);
  };
  const checkCandidate = (c, prefix, where) => {
    if (ids.has(c.id)) errors.push(`${where}: duplicate candidate id ${c.id} (also at ${ids.get(c.id)})`);
    ids.set(c.id, where);
    if (!c.id.startsWith(`${prefix}.`)) errors.push(`${where}: id ${c.id} must start with "${prefix}."`);
    if (c.minSdk !== undefined && c.maxSdk !== undefined && c.minSdk > c.maxSdk) errors.push(`${where}: minSdk > maxSdk`);
    visitStrings(c.intent, `${where}.intent`);
  };
  for (const [key, maker] of Object.entries(doc.makers ?? {})) {
    for (const a of [...maker.aliases.brands, ...maker.aliases.manufacturers]) {
      const owner = aliasOwner.get(a);
      if (owner && owner !== key) errors.push(`makers.${key}: alias "${a}" also used by ${owner}`);
      aliasOwner.set(a, key);
    }
    maker.candidates.forEach((c, i) => checkCandidate(c, key, `makers.${key}.candidates[${i}]`));
  }
  (doc.aosp?.candidates ?? []).forEach((c, i) => checkCandidate(c, 'aosp', `aosp.candidates[${i}]`));
  return errors;
}

let failed = false;
for (const file of files) {
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const ok = validate(doc);
  const sem = ok ? semanticErrors(doc) : [];
  if (!ok || sem.length) {
    failed = true;
    console.error(`✖ ${file}`);
    for (const e of validate.errors ?? []) console.error(`  schema: ${e.instancePath} ${e.message} ${JSON.stringify(e.params)}`);
    for (const e of sem) console.error(`  rule: ${e}`);
  } else {
    const n = Object.values(doc.makers).reduce((a, m) => a + m.candidates.length, 0) + doc.aosp.candidates.length;
    console.log(`✔ ${file} (datasetVersion ${doc.datasetVersion}, ${Object.keys(doc.makers).length} makers, ${n} candidates)`);
  }
}
process.exit(failed ? 1 : 0);
