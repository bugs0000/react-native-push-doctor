/**
 * Zero-dependency dataset validator (runtime-safe: no ajv, no Node APIs).
 *
 * Mirrors schema/dataset.schema.json plus the semantic rules of
 * scripts/validate.mjs, so an app can check a remote refresh before use.
 * The test suite cross-checks this validator against ajv on every entry.
 * MIT.
 */
import { PLACEHOLDERS, PURPOSES } from './types';
import type { OemDataset } from './types';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export const ROM_IDS = [
  'hyperos',
  'miui',
  'realmeui',
  'coloros',
  'originos',
  'funtouchos',
  'magicos',
  'harmonyos-next',
  'harmonyos',
  'emui',
  'oneui',
  'oxygenos',
  'h2os',
  'flyme',
  'nebulaaios',
  'redmagicos',
  'myos',
  'mifavor',
  'nubiaui',
  'smartisanos',
  'eui',
  'zui',
  'zuxos',
  'obricui',
  'rogui',
  '360ui',
  'hios',
  'xos',
  'itelos',
  'stock',
  'unknown',
] as const;

const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}/;
const ID = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const ACTION = /^[A-Za-z0-9_.]+$/;
const PKG = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const CLS = /^\.?[a-zA-Z][a-zA-Z0-9_$]*(\.[a-zA-Z0-9_$]+)*$/;
const ALIAS = /^[a-z0-9 _-]+$/;
const MAKER_KEY = /^[a-z0-9][a-z0-9-]*$/;
const VERSION = /^\d+(\.\d+)*$/;
const FLAG = /^FLAG_[A-Z_]+$/;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const PLACEHOLDER = /\{[a-zA-Z]+\}/g;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isInt = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v);

function only(
  o: Obj,
  allowed: readonly string[],
  where: string,
  errors: string[]
) {
  for (const k of Object.keys(o)) {
    if (!allowed.includes(k)) errors.push(`${where}: unknown property "${k}"`);
  }
}

function checkSource(s: unknown, where: string, errors: string[]) {
  if (!isObj(s)) return void errors.push(`${where}: must be an object`);
  only(s, ['name', 'url', 'retrieved', 'note'], where, errors);
  if (!isStr(s.name) || !s.name)
    errors.push(`${where}.name: required non-empty string`);
  if (!isStr(s.url) || !s.url)
    errors.push(`${where}.url: required non-empty string`);
  if (
    s.retrieved !== undefined &&
    !(isStr(s.retrieved) && DATE.test(s.retrieved))
  )
    errors.push(`${where}.retrieved: must be YYYY-MM-DD`);
  if (s.note !== undefined && !isStr(s.note))
    errors.push(`${where}.note: must be a string`);
}

function checkPlaceholders(v: unknown, where: string, errors: string[]) {
  if (isStr(v)) {
    for (const m of v.match(PLACEHOLDER) ?? []) {
      if (!(PLACEHOLDERS as readonly string[]).includes(m))
        errors.push(`${where}: unknown placeholder ${m}`);
    }
  } else if (Array.isArray(v)) {
    v.forEach((x, i) => checkPlaceholders(x, `${where}[${i}]`, errors));
  } else if (isObj(v)) {
    for (const [k, x] of Object.entries(v))
      checkPlaceholders(x, `${where}.${k}`, errors);
  }
}

function checkExtra(e: unknown, where: string, errors: string[]) {
  if (!isObj(e)) return void errors.push(`${where}: must be an object`);
  only(e, ['key', 'type', 'value'], where, errors);
  if (!isStr(e.key) || !e.key) errors.push(`${where}.key: required`);
  const v = e.value;
  switch (e.type) {
    case 'string':
      if (!isStr(v)) errors.push(`${where}.value: must be a string`);
      break;
    case 'boolean':
      if (typeof v !== 'boolean')
        errors.push(`${where}.value: must be a boolean`);
      break;
    case 'int':
    case 'long':
      if (!isInt(v)) errors.push(`${where}.value: must be an integer`);
      break;
    case 'string-array':
    case 'string-array-list':
      if (!Array.isArray(v) || !v.every(isStr))
        errors.push(`${where}.value: must be a string array`);
      break;
    case 'bundle':
      if (!Array.isArray(v))
        errors.push(`${where}.value: must be an array of extras`);
      else v.forEach((x, i) => checkExtra(x, `${where}.value[${i}]`, errors));
      break;
    default:
      errors.push(`${where}.type: unknown extra type ${String(e.type)}`);
  }
}

function checkIntent(i: unknown, where: string, errors: string[]) {
  if (!isObj(i)) return void errors.push(`${where}: must be an object`);
  only(
    i,
    [
      'action',
      'component',
      'launchPackage',
      'data',
      'categories',
      'extras',
      'flags',
    ],
    where,
    errors
  );
  if (
    i.action === undefined &&
    i.component === undefined &&
    i.launchPackage === undefined
  ) {
    errors.push(`${where}: needs action, component or launchPackage`);
  }
  if (i.action !== undefined && !(isStr(i.action) && ACTION.test(i.action)))
    errors.push(`${where}.action: invalid "${String(i.action)}"`);
  if (i.component !== undefined) {
    if (!isObj(i.component))
      errors.push(`${where}.component: must be an object`);
    else {
      only(i.component, ['package', 'class'], `${where}.component`, errors);
      if (!(isStr(i.component.package) && PKG.test(i.component.package)))
        errors.push(
          `${where}.component.package: invalid "${String(i.component.package)}"`
        );
      if (!(isStr(i.component.class) && CLS.test(i.component.class)))
        errors.push(
          `${where}.component.class: invalid "${String(i.component.class)}"`
        );
    }
  }
  if (
    i.launchPackage !== undefined &&
    !(isStr(i.launchPackage) && PKG.test(i.launchPackage))
  )
    errors.push(`${where}.launchPackage: invalid`);
  if (i.data !== undefined && !isStr(i.data))
    errors.push(`${where}.data: must be a string`);
  if (
    i.categories !== undefined &&
    !(Array.isArray(i.categories) && i.categories.every(isStr))
  )
    errors.push(`${where}.categories: must be strings`);
  if (
    i.flags !== undefined &&
    !(Array.isArray(i.flags) && i.flags.every((f) => isStr(f) && FLAG.test(f)))
  )
    errors.push(`${where}.flags: must be FLAG_* names`);
  if (i.extras !== undefined) {
    if (!Array.isArray(i.extras))
      errors.push(`${where}.extras: must be an array`);
    else
      i.extras.forEach((e, k) =>
        checkExtra(e, `${where}.extras[${k}]`, errors)
      );
  }
  checkPlaceholders(i, where, errors);
}

function checkCandidate(
  c: unknown,
  prefix: string,
  where: string,
  ids: Map<string, string>,
  errors: string[]
) {
  if (!isObj(c)) return void errors.push(`${where}: must be an object`);
  only(
    c,
    [
      'id',
      'purpose',
      'intent',
      'opensFor',
      'transparent',
      'roms',
      'minRom',
      'maxRom',
      'minSdk',
      'maxSdk',
      'region',
      'requires',
      'sources',
      'verified',
      'knownFailures',
      'notes',
    ],
    where,
    errors
  );
  if (!(isStr(c.id) && ID.test(c.id)))
    errors.push(`${where}.id: invalid "${String(c.id)}"`);
  else {
    if (ids.has(c.id))
      errors.push(
        `${where}: duplicate candidate id ${c.id} (also at ${ids.get(c.id)})`
      );
    ids.set(c.id, where);
    if (!c.id.startsWith(`${prefix}.`))
      errors.push(`${where}: id ${c.id} must start with "${prefix}."`);
  }
  if (!(PURPOSES as readonly unknown[]).includes(c.purpose))
    errors.push(`${where}.purpose: unknown "${String(c.purpose)}"`);
  checkIntent(c.intent, `${where}.intent`, errors);
  if (
    c.opensFor !== undefined &&
    !['app', 'list', 'home'].includes(c.opensFor as string)
  )
    errors.push(`${where}.opensFor: invalid`);
  if (c.transparent !== undefined && typeof c.transparent !== 'boolean')
    errors.push(`${where}.transparent: must be boolean`);
  if (
    c.roms !== undefined &&
    !(
      Array.isArray(c.roms) &&
      c.roms.every((r) => (ROM_IDS as readonly unknown[]).includes(r))
    )
  )
    errors.push(`${where}.roms: unknown rom id`);
  for (const k of ['minRom', 'maxRom'] as const) {
    if (c[k] !== undefined && !(isStr(c[k]) && VERSION.test(c[k] as string)))
      errors.push(`${where}.${k}: must be dotted numeric`);
  }
  for (const k of ['minSdk', 'maxSdk'] as const) {
    if (c[k] !== undefined && !(isInt(c[k]) && (c[k] as number) >= 1))
      errors.push(`${where}.${k}: must be an integer >= 1`);
  }
  if (isInt(c.minSdk) && isInt(c.maxSdk) && c.minSdk > c.maxSdk)
    errors.push(`${where}: minSdk > maxSdk`);
  if (c.region !== undefined && !['cn', 'global'].includes(c.region as string))
    errors.push(`${where}.region: invalid`);
  if (
    c.requires !== undefined &&
    !['batteryExemptionRequest', 'fullScreenIntent', 'exactAlarm'].includes(
      c.requires as string
    )
  )
    errors.push(`${where}.requires: invalid`);
  if (!Array.isArray(c.sources) || c.sources.length < 1)
    errors.push(`${where}.sources: at least one source required`);
  else
    c.sources.forEach((s, i) =>
      checkSource(s, `${where}.sources[${i}]`, errors)
    );
  if (!Array.isArray(c.verified))
    errors.push(`${where}.verified: required array`);
  else
    c.verified.forEach((v, i) => {
      const w = `${where}.verified[${i}]`;
      if (!isObj(v)) return void errors.push(`${w}: must be an object`);
      only(
        v,
        [
          'device',
          'model',
          'rom',
          'romVersion',
          'sdk',
          'date',
          'by',
          'result',
          'page',
          'note',
        ],
        w,
        errors
      );
      if (!isStr(v.device)) errors.push(`${w}.device: required`);
      if (!(ROM_IDS as readonly unknown[]).includes(v.rom))
        errors.push(`${w}.rom: unknown`);
      if (!isStr(v.romVersion)) errors.push(`${w}.romVersion: required string`);
      if (!(isInt(v.sdk) && v.sdk >= 1))
        errors.push(`${w}.sdk: required integer`);
      if (!(isStr(v.date) && DATE.test(v.date)))
        errors.push(`${w}.date: must be YYYY-MM-DD`);
      if (!(isStr(v.by) && v.by)) errors.push(`${w}.by: required`);
      if (!['opened', 'failed', 'wrong-page'].includes(v.result as string))
        errors.push(`${w}.result: invalid`);
    });
  if (c.knownFailures !== undefined) {
    if (!Array.isArray(c.knownFailures))
      errors.push(`${where}.knownFailures: must be an array`);
    else
      c.knownFailures.forEach((f, i) => {
        const w = `${where}.knownFailures[${i}]`;
        if (!isObj(f)) return void errors.push(`${w}: must be an object`);
        only(f, ['error', 'note', 'source'], w, errors);
        if (!isStr(f.error)) errors.push(`${w}.error: required`);
        if (f.source !== undefined)
          checkSource(f.source, `${w}.source`, errors);
      });
  }
  if (c.notes !== undefined && !isStr(c.notes))
    errors.push(`${where}.notes: must be a string`);
}

/** Validate a dataset document. Never throws. */
export function validateDataset(doc: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObj(doc))
    return { valid: false, errors: ['dataset: must be an object'] };
  only(
    doc,
    [
      '$schema',
      'schemaVersion',
      'datasetVersion',
      'generatedAt',
      'expiresAt',
      'license',
      'attribution',
      'makers',
      'aosp',
      'signature',
    ],
    'dataset',
    errors
  );
  if (doc.schemaVersion !== 1) errors.push('schemaVersion: must be 1');
  if (!(isStr(doc.datasetVersion) && SEMVER.test(doc.datasetVersion)))
    errors.push('datasetVersion: must be semver');
  if (!(isStr(doc.generatedAt) && !Number.isNaN(Date.parse(doc.generatedAt))))
    errors.push('generatedAt: must be an ISO date-time');
  if (
    doc.expiresAt !== undefined &&
    !(isStr(doc.expiresAt) && !Number.isNaN(Date.parse(doc.expiresAt)))
  ) {
    errors.push('expiresAt: must be an ISO date-time');
  }
  if (!isStr(doc.license)) errors.push('license: required');
  if (!Array.isArray(doc.attribution))
    errors.push('attribution: required array');
  else
    doc.attribution.forEach((s, i) =>
      checkSource(s, `attribution[${i}]`, errors)
    );
  const ids = new Map<string, string>();
  const aliasOwner = new Map<string, string>();
  if (!isObj(doc.makers)) errors.push('makers: required object');
  else
    for (const [key, m] of Object.entries(doc.makers)) {
      const w = `makers.${key}`;
      if (!MAKER_KEY.test(key) || key === 'aosp')
        errors.push(`${w}: invalid maker key`);
      if (!isObj(m)) {
        errors.push(`${w}: must be an object`);
        continue;
      }
      only(
        m,
        [
          'name',
          'aliases',
          'roms',
          'aggressiveness',
          'aggressivenessSource',
          'dkmaUrl',
          'candidates',
          'notes',
        ],
        w,
        errors
      );
      if (!isStr(m.name)) errors.push(`${w}.name: required`);
      if (
        !isObj(m.aliases) ||
        !Array.isArray(m.aliases.brands) ||
        !Array.isArray(m.aliases.manufacturers)
      )
        errors.push(`${w}.aliases: brands[] and manufacturers[] required`);
      else {
        only(m.aliases, ['brands', 'manufacturers'], `${w}.aliases`, errors);
        for (const a of [
          ...(m.aliases.brands as unknown[]),
          ...(m.aliases.manufacturers as unknown[]),
        ]) {
          if (!(isStr(a) && ALIAS.test(a)))
            errors.push(`${w}.aliases: invalid alias "${String(a)}"`);
          else {
            const owner = aliasOwner.get(a);
            if (owner && owner !== key)
              errors.push(`${w}: alias "${a}" also used by ${owner}`);
            aliasOwner.set(a, key);
          }
        }
      }
      if (!(
        Array.isArray(m.roms) &&
        m.roms.every((r) => (ROM_IDS as readonly unknown[]).includes(r))
      ))
        errors.push(`${w}.roms: unknown rom id`);
      if (!(
        isInt(m.aggressiveness) &&
        m.aggressiveness >= 0 &&
        m.aggressiveness <= 5
      ))
        errors.push(`${w}.aggressiveness: integer 0..5`);
      if (m.aggressivenessSource !== undefined)
        checkSource(
          m.aggressivenessSource,
          `${w}.aggressivenessSource`,
          errors
        );
      if (m.dkmaUrl !== undefined && !isStr(m.dkmaUrl))
        errors.push(`${w}.dkmaUrl: must be a string`);
      if (!Array.isArray(m.candidates))
        errors.push(`${w}.candidates: required array`);
      else
        m.candidates.forEach((c, i) =>
          checkCandidate(c, key, `${w}.candidates[${i}]`, ids, errors)
        );
    }
  if (!isObj(doc.aosp) || !Array.isArray(doc.aosp.candidates))
    errors.push('aosp.candidates: required array');
  else {
    only(doc.aosp, ['candidates'], 'aosp', errors);
    doc.aosp.candidates.forEach((c, i) =>
      checkCandidate(c, 'aosp', `aosp.candidates[${i}]`, ids, errors)
    );
  }
  if (doc.signature !== undefined) {
    const s = doc.signature;
    if (!isObj(s)) errors.push('signature: must be an object');
    else {
      only(s, ['alg', 'keyId', 'value'], 'signature', errors);
      if (s.alg !== 'ed25519') errors.push('signature.alg: must be ed25519');
      if (!(isStr(s.keyId) && s.keyId))
        errors.push('signature.keyId: required');
      if (!(isStr(s.value) && B64.test(s.value)))
        errors.push('signature.value: must be base64');
    }
  }
  return { valid: errors.length === 0, errors };
}

/** Throwing variant with a typed result. */
export function assertValidDataset(doc: unknown): OemDataset {
  const r = validateDataset(doc);
  if (!r.valid) {
    throw new Error(
      `invalid android-oem-settings dataset:\n  ${r.errors.slice(0, 20).join('\n  ')}`
    );
  }
  return doc as OemDataset;
}

/** Compare semver strings (prerelease sorts before release). -1, 0, 1. */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) => {
    const [core = '', pre] = v.split('-', 2);
    return { nums: core.split('.').map((x) => Number(x) || 0), pre };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  if (x.pre === y.pre) return 0;
  if (x.pre === undefined) return 1;
  if (y.pre === undefined) return -1;
  return x.pre < y.pre ? -1 : 1;
}

/**
 * Remote-refresh gate (CONTRACT.md §6): accept only a valid document with the
 * same schemaVersion and a strictly greater datasetVersion. Signature checking
 * is done by the core runtime with its public keys before calling this.
 */
export function isAcceptableUpdate(
  current: Pick<OemDataset, 'schemaVersion' | 'datasetVersion'>,
  candidate: unknown
): ValidationResult {
  const r = validateDataset(candidate);
  if (!r.valid) return r;
  const c = candidate as OemDataset;
  const errors: string[] = [];
  if (c.schemaVersion !== current.schemaVersion)
    errors.push('schemaVersion differs');
  if (compareSemver(c.datasetVersion, current.datasetVersion) <= 0)
    errors.push(
      `datasetVersion ${c.datasetVersion} is not newer than ${current.datasetVersion}`
    );
  return { valid: errors.length === 0, errors };
}
