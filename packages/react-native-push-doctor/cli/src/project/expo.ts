/**
 * Expo config loading. Never evaluates app.config.(js|ts) in-process:
 *  - 'cli': runs the project's own local Expo CLI (`expo config --json`, no npx, EXPO_OFFLINE=1);
 *    with `--type introspect` the result includes the AndroidManifest that config plugins produce.
 *  - 'static': app.json only; a dynamic config is reported as unevaluated (lower confidence).
 * Docs: https://docs.expo.dev/workflow/configuration/ , https://docs.expo.dev/more/expo-cli/#config
 */
import { spawnSync } from 'child_process';
import * as path from 'path';
import { exists, readJson, rel, resolvePackageDir } from './fsutil';

export type ExpoConfigSource =
  'cli-introspect' | 'cli-public' | 'static-json' | 'provided' | 'unevaluated';

export interface ExpoInfo {
  /** The `expo` object (ExpoConfig). Empty object when unevaluated. */
  config: Record<string, any>;
  source: ExpoConfigSource;
  /** Config file the user edits (project-relative). */
  file?: string;
  dynamic: boolean;
  /** Plugin names in config order. */
  plugins: string[];
  /** Plugin props by name. */
  pluginProps: Record<string, unknown>;
  /** AndroidManifest XML produced by config plugins (introspect only). */
  introspectedManifestXml?: string;
  /** Why evaluation fell back, if it did. */
  note?: string;
}

export type ExpoMode = 'auto' | 'cli' | 'static';

const DYNAMIC = [
  'app.config.ts',
  'app.config.js',
  'app.config.mjs',
  'app.config.cjs',
];

export function loadExpo(
  root: string,
  opts: {
    mode: ExpoMode;
    allowExec: boolean;
    providedConfigFile?: string;
    timeoutMs?: number;
  }
): ExpoInfo | undefined {
  const appJsonPath = path.join(root, 'app.json');
  const dynamicFile = DYNAMIC.map((f) => path.join(root, f)).find(exists);
  const appJson = readJson<Record<string, any>>(appJsonPath);
  const hasExpoDep = !!resolvePackageDir(root, 'expo') || hasDep(root, 'expo');
  if (!appJson && !dynamicFile && !opts.providedConfigFile) return undefined;
  if (
    !hasExpoDep &&
    !dynamicFile &&
    !(appJson && appJson.expo) &&
    !opts.providedConfigFile
  ) {
    return undefined; // a bare RN app.json ({name, displayName}) is not an Expo config
  }

  const staticExpo = appJson ? (appJson.expo ?? appJson) : undefined;
  const fileRel = dynamicFile
    ? rel(root, dynamicFile)
    : appJson
      ? 'app.json'
      : undefined;

  if (opts.providedConfigFile) {
    const provided = readJson<Record<string, any>>(
      path.resolve(root, opts.providedConfigFile)
    );
    if (provided) {
      const exp = provided.exp ?? provided.expo ?? provided;
      return finish(exp, 'provided', fileRel, !!dynamicFile);
    }
  }

  const wantCli =
    opts.mode === 'cli' || (opts.mode === 'auto' && !!dynamicFile);
  let note: string | undefined;
  if (wantCli) {
    if (!opts.allowExec) {
      note = 'Expo CLI evaluation disabled (--no-exec).';
    } else {
      const expoDir = resolvePackageDir(root, 'expo');
      const cliBin = expoDir ? path.join(expoDir, 'bin', 'cli') : undefined;
      if (!cliBin || !exists(cliBin)) {
        note =
          'Local Expo CLI not installed (node_modules/expo/bin/cli); run npm install to evaluate app.config.';
      } else {
        for (const type of ['introspect', 'public'] as const) {
          const res = spawnSync(
            process.execPath,
            [cliBin, 'config', '--json', '--type', type],
            {
              cwd: root,
              encoding: 'utf8',
              timeout: opts.timeoutMs ?? 60000,
              maxBuffer: 64 * 1024 * 1024,
              env: {
                ...process.env,
                EXPO_OFFLINE: '1',
                EXPO_NO_TELEMETRY: '1',
                CI: '1',
                EXPO_NO_DOTENV: process.env.EXPO_NO_DOTENV,
              },
            }
          );
          if (res.status === 0 && res.stdout) {
            const json = extractJson(res.stdout);
            if (json) {
              return finish(
                json,
                type === 'introspect' ? 'cli-introspect' : 'cli-public',
                fileRel,
                !!dynamicFile
              );
            }
          }
          note = `expo config --type ${type} failed${res.error ? `: ${res.error.message}` : res.stderr ? `: ${res.stderr.trim().split('\n').slice(-1)[0]}` : ''}`;
        }
      }
    }
  }
  if (dynamicFile) {
    // Static fallback: app.json may still exist next to app.config.js (it is passed in as `config`).
    const info = finish(
      staticExpo ?? {},
      staticExpo ? 'static-json' : 'unevaluated',
      fileRel,
      true
    );
    info.note = note ?? 'Dynamic config not evaluated.';
    if (!staticExpo) info.source = 'unevaluated';
    return info;
  }
  return finish(staticExpo ?? {}, 'static-json', fileRel, false);
}

function hasDep(root: string, name: string): boolean {
  const pkg = readJson<Record<string, any>>(path.join(root, 'package.json'));
  return !!(
    pkg &&
    ((pkg.dependencies ?? {})[name] || (pkg.devDependencies ?? {})[name])
  );
}

function extractJson(stdout: string): Record<string, any> | undefined {
  const start = stdout.indexOf('{');
  if (start === -1) return undefined;
  try {
    return JSON.parse(stdout.slice(start));
  } catch {
    return undefined;
  }
}

function finish(
  exp: Record<string, any>,
  source: ExpoConfigSource,
  file: string | undefined,
  dynamic: boolean
): ExpoInfo {
  const plugins: string[] = [];
  const pluginProps: Record<string, unknown> = {};
  for (const p of Array.isArray(exp.plugins) ? exp.plugins : []) {
    if (typeof p === 'string') {
      plugins.push(p);
    } else if (Array.isArray(p) && typeof p[0] === 'string') {
      plugins.push(p[0]);
      pluginProps[p[0]] = p[1];
    }
  }
  const manifestJs = exp._internal?.modResults?.android?.manifest;
  return {
    config: exp,
    source,
    file,
    dynamic,
    plugins,
    pluginProps,
    introspectedManifestXml: manifestJs ? xml2jsToXml(manifestJs) : undefined,
  };
}

/** Serialize the xml2js object form used by @expo/config-plugins back to XML. */
export function xml2jsToXml(obj: Record<string, any>): string {
  const esc = (s: unknown) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  const node = (name: string, v: any): string => {
    if (v == null) return '';
    if (typeof v !== 'object') return `<${name}>${esc(v)}</${name}>`;
    const attrs = v.$
      ? Object.entries(v.$)
          .map(([k, a]) => ` ${k}="${esc(a)}"`)
          .join('')
      : '';
    let inner = '';
    for (const [k, c] of Object.entries(v)) {
      if (k === '$') continue;
      if (k === '_') inner += esc(c);
      else if (Array.isArray(c)) inner += c.map((x) => node(k, x)).join('\n');
      else inner += node(k, c);
    }
    return inner
      ? `<${name}${attrs}>\n${inner}\n</${name}>`
      : `<${name}${attrs}/>`;
  };
  const [rootName, rootVal] = Object.entries(obj)[0] ?? ['manifest', {}];
  return node(rootName, rootVal);
}

/** Expo `android.permissions` accepts short names ("CAMERA"); normalise to fully-qualified. */
export function normalizePermission(p: string): string {
  return p.includes('.') ? p : `android.permission.${p}`;
}
