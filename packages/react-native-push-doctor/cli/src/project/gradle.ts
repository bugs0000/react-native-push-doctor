/**
 * Best-effort static reading of SDK levels from Gradle files (Groovy + Kotlin DSL).
 * Handles the patterns used by the RN template (`rootProject.ext.targetSdkVersion`)
 * and Expo prebuild (`Integer.parseInt(findProperty('android.targetSdkVersion') ?: '35')`).
 */
import * as path from 'path';
import { readText } from './fsutil';
import type { Confidence } from '../types';

export interface SdkValue {
  value: number;
  source: string;
  confidence: Confidence;
  /** The real value is this OR HIGHER (version missing from the policy defaults table). */
  lowerBound?: boolean;
}

export interface GradleSdks {
  targetSdk?: SdkValue;
  compileSdk?: SdkValue;
  minSdk?: SdkValue;
}

function parseProperties(text: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!text) return out;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([^#!=:\s][^=:]*?)\s*[=:]\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]!] = m[2]!;
  }
  return out;
}

/** Collect `name = 123` style assignments from an ext {} / extra block anywhere in a file. */
function collectAssignments(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re =
    /(?:^|[\s{;])(?:set\(\s*"(\w+)"\s*,\s*([^)\n]+)\)|(?:val\s+|def\s+|ext\.)?(\w+)\s*=\s*([^\n;]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const k = m[1] ?? m[3];
    const v = (m[2] ?? m[4] ?? '').trim();
    if (k && !(k in out)) out[k] = v;
  }
  return out;
}

const STRIP_COMMENTS = (t: string) =>
  t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

export function readGradleSdks(
  androidDir: string,
  rel: (f: string) => string
): GradleSdks {
  const appGroovy = path.join(androidDir, 'app', 'build.gradle');
  const appKts = path.join(androidDir, 'app', 'build.gradle.kts');
  const rootGroovy = path.join(androidDir, 'build.gradle');
  const rootKts = path.join(androidDir, 'build.gradle.kts');
  const appFile = readText(appGroovy) != null ? appGroovy : appKts;
  const appText = STRIP_COMMENTS(readText(appFile) ?? '');
  const rootFile = readText(rootGroovy) != null ? rootGroovy : rootKts;
  const rootText = STRIP_COMMENTS(readText(rootFile) ?? '');
  const props = parseProperties(
    readText(path.join(androidDir, 'gradle.properties'))
  );
  const rootVars = collectAssignments(rootText);
  const tomlText = readText(
    path.join(androidDir, 'gradle', 'libs.versions.toml')
  );
  const toml = parseProperties(tomlText?.replace(/"/g, ''));

  const resolve = (
    expr: string,
    depth = 0
  ): { value?: number; via: string } => {
    expr = expr.trim().replace(/^\(|\)$/g, '');
    if (depth > 5) return { via: expr };
    if (/^\d+$/.test(expr))
      return { value: parseInt(expr, 10), via: 'literal' };
    // Integer.parseInt(findProperty('x') ?: '35') / (findProperty("x") ?: "35").toInteger()
    const fp =
      /findProperty\(\s*['"]([^'"]+)['"]\s*\)\s*\?:\s*['"]?(\d+)['"]?/.exec(
        expr
      );
    if (fp) {
      const p = props[fp[1]!];
      if (p && /^\d+$/.test(p))
        return { value: parseInt(p, 10), via: `gradle.properties ${fp[1]}` };
      return {
        value: parseInt(fp[2]!, 10),
        via: `default of findProperty('${fp[1]}')`,
      };
    }
    // rootProject.ext.targetSdkVersion / rootProject.extra["x"] / ext.x
    const ext =
      /(?:rootProject\.)?(?:ext|extra)(?:\.get\(\s*"|\[\s*"|\.)(\w+)/.exec(
        expr
      ) ?? /^(\w+)$/.exec(expr);
    if (ext) {
      const v = rootVars[ext[1]!];
      if (v != null) {
        const r = resolve(v, depth + 1);
        return { value: r.value, via: `${rel(rootFile)} ${ext[1]}` };
      }
      const p = props[ext[1]!];
      if (p && /^\d+$/.test(p))
        return { value: parseInt(p, 10), via: `gradle.properties ${ext[1]}` };
    }
    // libs.versions.targetSdk.get().toInt()
    const lv = /libs\.versions\.([\w.]+?)\.get\(\)/.exec(expr);
    if (lv) {
      const key = lv[1]!.replace(/\./g, '-');
      const v = toml[key] ?? toml[lv[1]!];
      if (v && /^\d+$/.test(v))
        return { value: parseInt(v, 10), via: `libs.versions.toml ${key}` };
    }
    const num = /(\d{2})/.exec(expr);
    if (num && /toInteger|toInt|parseInt/.test(expr))
      return { value: parseInt(num[1]!, 10), via: 'expression' };
    return { via: expr };
  };

  const pick = (names: string[]): SdkValue | undefined => {
    for (const n of names) {
      const m = new RegExp(`\\b${n}\\b\\s*(?:=|\\s)\\s*([^\\n]+)`).exec(
        appText
      );
      if (!m) continue;
      const r = resolve(m[1]!);
      if (r.value != null) {
        return {
          value: r.value,
          source:
            r.via === 'literal' ? rel(appFile) : `${rel(appFile)} -> ${r.via}`,
          confidence:
            r.via.startsWith('default of') || r.via === 'expression'
              ? 'medium'
              : 'high',
        };
      }
    }
    return undefined;
  };

  return {
    targetSdk: pick(['targetSdkVersion', 'targetSdk']),
    compileSdk: pick(['compileSdkVersion', 'compileSdk']),
    minSdk: pick(['minSdkVersion', 'minSdk']),
  };
}
