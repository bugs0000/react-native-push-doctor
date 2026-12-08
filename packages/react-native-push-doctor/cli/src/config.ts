/**
 * Config file discovery + validation. Looked up in the project root:
 * push-doctor.config.js | .cjs | .json, .push-doctorrc.json, package.json "pushDoctor".
 */
import * as fs from 'fs';
import * as path from 'path';
import { PROFILES, SEVERITIES, type Profile, type Severity } from './types';
import type { RuleSetting } from './engine';
import type { RuleDef } from './rules/define';

export interface RulePlugin {
  name: string;
  rules: RuleDef<any>[];
}

export interface PushDoctorConfig {
  $schema?: string;
  profile?: Profile | Profile[];
  failOn?: Severity;
  strict?: boolean;
  rules?: Record<string, RuleSetting>;
  /** Custom profile weights (CONTRACT §3): severity shifts by exact id or "prefix.*", applied after the profile. */
  profileWeights?: Record<string, number>;
  baseline?: string;
  plugins?: (string | RulePlugin)[];
  android?: {
    manifest?: string;
    mergedManifest?: string;
    mergerReport?: string;
    variant?: string;
    targetSdk?: number;
    useMerged?: boolean;
  };
  expo?: { config?: 'auto' | 'cli' | 'static'; configFile?: string };
  policy?: {
    file?: string;
    updateUrl?: string;
    publicKeys?: Record<string, string>;
    cacheDir?: string;
  };
}

export const CONFIG_FILES = [
  'push-doctor.config.js',
  'push-doctor.config.cjs',
  'push-doctor.config.json',
  '.push-doctorrc.json',
];

export class ConfigError extends Error {}

export function findConfig(root: string): string | undefined {
  for (const f of CONFIG_FILES) {
    const p = path.join(root, f);
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

export function loadConfig(
  root: string,
  explicit?: string
): { config: PushDoctorConfig; file?: string } {
  const file = explicit ? path.resolve(root, explicit) : findConfig(root);
  let raw: unknown;
  if (file) {
    if (!fs.existsSync(file))
      throw new ConfigError(`Config file not found: ${file}`);
    if (/\.c?js$/.test(file)) {
      const mod = require(file);
      raw = mod && mod.__esModule && mod.default ? mod.default : mod;
    } else {
      try {
        raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (e) {
        throw new ConfigError(`${file}: ${(e as Error).message}`);
      }
    }
  } else {
    try {
      const pkg = JSON.parse(
        fs.readFileSync(path.join(root, 'package.json'), 'utf8')
      );
      if (pkg && pkg.pushDoctor)
        return {
          config: validateConfig(pkg.pushDoctor, 'package.json#pushDoctor'),
          file: path.join(root, 'package.json'),
        };
    } catch {
      /* no package.json */
    }
    return { config: {} };
  }
  return { config: validateConfig(raw, file), file };
}

export function validateConfig(raw: unknown, where: string): PushDoctorConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new ConfigError(`${where}: config must be an object`);
  const c = raw as PushDoctorConfig;
  const known = [
    '$schema',
    'profile',
    'failOn',
    'strict',
    'rules',
    'profileWeights',
    'baseline',
    'plugins',
    'android',
    'expo',
    'policy',
  ];
  for (const k of Object.keys(c))
    if (!known.includes(k))
      throw new ConfigError(`${where}: unknown key "${k}"`);
  for (const p of c.profile == null
    ? []
    : Array.isArray(c.profile)
      ? c.profile
      : [c.profile]) {
    if (!PROFILES.includes(p))
      throw new ConfigError(
        `${where}: unknown profile "${p}" (use ${PROFILES.join(', ')})`
      );
  }
  if (c.failOn && !SEVERITIES.includes(c.failOn))
    throw new ConfigError(
      `${where}: failOn must be one of ${SEVERITIES.join(', ')}`
    );
  for (const [id, v] of Object.entries(c.rules ?? {})) {
    if (v !== 'off' && !SEVERITIES.includes(v as Severity))
      throw new ConfigError(
        `${where}: rules.${id} must be "off" or a severity`
      );
  }
  if (c.expo?.config && !['auto', 'cli', 'static'].includes(c.expo.config))
    throw new ConfigError(`${where}: expo.config must be auto, cli or static`);
  return c;
}

/** Load third-party rule plugins: a module path/package exporting { name, rules } (or a function returning it). */
/** Built-in rule namespaces (CONTRACT.md: the CLI owns these; the runtime owns android.* / ios.*). */
export const RESERVED_NAMESPACES = [
  'manifest',
  'policy',
  'payload',
  'plist',
  'config',
  'android',
  'ios',
];

export function loadPlugins(
  root: string,
  specs: PushDoctorConfig['plugins']
): RulePlugin[] {
  const out: RulePlugin[] = [];
  for (const spec of specs ?? []) {
    let mod: unknown = spec;
    if (typeof spec === 'string') {
      const target =
        spec.startsWith('.') || path.isAbsolute(spec)
          ? path.resolve(root, spec)
          : require.resolve(spec, { paths: [root] });
      try {
        mod = require(target);
      } catch (e) {
        throw new ConfigError(
          `Plugin ${spec} could not be loaded: ${(e as Error).message}`
        );
      }
    }
    let m = mod as any;
    if (m && m.__esModule && m.default) m = m.default;
    if (typeof m === 'function') m = m();
    if (!m || !Array.isArray(m.rules))
      throw new ConfigError(
        `Plugin ${typeof spec === 'string' ? spec : '(inline)'} must export { name, rules: [...] }`
      );
    const name = String(m.name ?? spec);
    out.push({
      name,
      rules: m.rules.map((r: any) => {
        if (!r || typeof r.id !== 'string' || typeof r.check !== 'function')
          throw new ConfigError(
            `Plugin ${name}: every rule needs an id and a check() function`
          );
        // Fail loudly (eslint linter.js style): a bad plugin must not silently produce wrong reports.
        if (!/^[a-z0-9@/_-]+(\.[a-z0-9_-]+)+$/.test(r.id))
          throw new ConfigError(
            `Plugin ${name}: rule id "${r.id}" must be dotted lowercase, e.g. "acme.no-foo"`
          );
        if (RESERVED_NAMESPACES.includes(r.id.split('.')[0]))
          throw new ConfigError(
            `Plugin ${name}: rule id "${r.id}" uses a namespace reserved for built-in rules (${RESERVED_NAMESPACES.join(', ')})`
          );
        if (
          r.defaultSeverity !== undefined &&
          !SEVERITIES.includes(r.defaultSeverity)
        )
          throw new ConfigError(
            `Plugin ${name}: rule ${r.id} has invalid defaultSeverity "${r.defaultSeverity}"`
          );
        if (
          r.scope !== undefined &&
          r.scope !== 'project' &&
          r.scope !== 'payload'
        )
          throw new ConfigError(
            `Plugin ${name}: rule ${r.id} scope must be "project" or "payload"`
          );
        if (typeof r.docsUrl !== 'string' || !/^https:\/\//.test(r.docsUrl))
          throw new ConfigError(
            `Plugin ${name}: rule ${r.id} needs a docsUrl (https URL): every finding links to its documentation`
          );
        return {
          title: r.id,
          category: 'project',
          platform: 'both',
          scope: 'project',
          defaultSeverity: 'medium',
          description: '',
          sources: [],
          ...r,
          tags: [...(r.tags ?? []), `plugin:${name}`],
        };
      }),
    });
  }
  return out;
}

export function profilesOf(c: PushDoctorConfig): Profile[] {
  return c.profile == null
    ? []
    : Array.isArray(c.profile)
      ? c.profile
      : [c.profile];
}
