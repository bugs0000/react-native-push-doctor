/**
 * --fix: minimal, formatting-preserving text edits.
 *  - AndroidManifest.xml: add <uses-permission> / tools:node="remove" (adds xmlns:tools when missing)
 *  - app.json: expo.android.permissions / expo.android.blockedPermissions
 * Dynamic app.config.(js|ts) is never rewritten: a manual snippet is printed instead.
 * Safe fixes run with --fix; unsafe ones (removing a permission changes app behaviour)
 * need --unsafe-fixes or --fix-rule <id>.
 */
import * as fs from 'fs';
import * as path from 'path';
import type { ResolvedFinding } from './types';

export interface FixPlanItem {
  ruleId: string;
  file: string;
  description: string;
  applied: boolean;
  manual?: string;
}

export interface FixOptions {
  root: string;
  unsafe: boolean;
  onlyRules?: string[];
  dryRun: boolean;
  manifestPath?: string;
}

const TOOLS_NS = 'xmlns:tools="http://schemas.android.com/tools"';

export function selectFixable(
  findings: ResolvedFinding[],
  o: Pick<FixOptions, 'unsafe' | 'onlyRules'>
): ResolvedFinding[] {
  return findings.filter((f) => {
    if (!f.fix || f.fix.kind === 'manual' || f.suppressed) return false;
    if (o.onlyRules?.length) return o.onlyRules.includes(f.ruleId);
    return f.fix.safe || o.unsafe;
  });
}

export function applyFixes(
  findings: ResolvedFinding[],
  o: FixOptions
): FixPlanItem[] {
  const plan: FixPlanItem[] = [];
  const files = new Map<string, string>(); // abs path -> new content
  const read = (abs: string) => files.get(abs) ?? fs.readFileSync(abs, 'utf8');
  const seen = new Set<string>();
  for (const f of selectFixable(findings, o)) {
    const fix = f.fix!;
    const perm = fix.params?.permission;
    if (!perm) continue;
    const key = `${fix.kind}:${perm}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (
      fix.kind === 'manifest-add-permission' ||
      fix.kind === 'manifest-remove-permission'
    ) {
      const abs = path.resolve(
        o.root,
        o.manifestPath ?? 'android/app/src/main/AndroidManifest.xml'
      );
      const rel = path.relative(o.root, abs).split(path.sep).join('/');
      if (!fs.existsSync(abs)) {
        plan.push({
          ruleId: f.ruleId,
          file: rel,
          description: fix.description,
          applied: false,
          manual: 'AndroidManifest.xml not found',
        });
        continue;
      }
      const next =
        fix.kind === 'manifest-add-permission'
          ? addPermission(read(abs), perm)
          : removePermission(read(abs), perm);
      files.set(abs, next);
      plan.push({
        ruleId: f.ruleId,
        file: rel,
        description: fix.description,
        applied: !o.dryRun,
      });
    } else if (
      fix.kind === 'expo-add-permission' ||
      fix.kind === 'expo-block-permission'
    ) {
      const abs = path.join(o.root, 'app.json');
      const dynamic = [
        'app.config.js',
        'app.config.ts',
        'app.config.mjs',
        'app.config.cjs',
      ].find((n) => fs.existsSync(path.join(o.root, n)));
      const listKey =
        fix.kind === 'expo-add-permission'
          ? 'permissions'
          : 'blockedPermissions';
      if (dynamic || !fs.existsSync(abs)) {
        plan.push({
          ruleId: f.ruleId,
          file: dynamic ?? 'app.json',
          description: fix.description,
          applied: false,
          manual: `Add "${perm}" to android.${listKey} in ${dynamic ?? 'your Expo config'} (dynamic configs are not rewritten).`,
        });
        continue;
      }
      files.set(abs, editExpoList(read(abs), listKey, perm));
      plan.push({
        ruleId: f.ruleId,
        file: 'app.json',
        description: fix.description,
        applied: !o.dryRun,
      });
    }
  }
  if (!o.dryRun)
    for (const [abs, content] of files) fs.writeFileSync(abs, content);
  return plan;
}

function ensureToolsNs(xml: string): string {
  if (xml.includes('http://schemas.android.com/tools')) return xml;
  return xml.replace(/<manifest\b/, `<manifest ${TOOLS_NS}`);
}

function insertionPoint(xml: string): { index: number; indent: string } {
  const perms = [
    ...xml.matchAll(
      /^([ \t]*)<uses-permission(?:-sdk-23)?\b[^>]*\/?>[^\n]*\n/gm
    ),
  ];
  if (perms.length) {
    const last = perms[perms.length - 1]!;
    return { index: last.index! + last[0].length, indent: last[1]! };
  }
  const m = /<manifest\b[^>]*>[^\n]*\n/.exec(xml);
  if (!m) throw new Error('No <manifest> start tag');
  const app = /^([ \t]*)<application\b/m.exec(xml);
  return { index: m.index + m[0].length, indent: app?.[1] ?? '    ' };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** <uses-permission> start tags for `perm`, whatever the attribute order. */
function permissionTags(
  xml: string,
  perm: string
): { index: number; tag: string; remove: boolean }[] {
  const out: { index: number; tag: string; remove: boolean }[] = [];
  const nameRe = new RegExp(
    `\\bandroid:name\\s*=\\s*["']${escapeRe(perm)}["']`
  );
  for (const m of xml.matchAll(/<uses-permission\b[^>]*>/g)) {
    if (!nameRe.test(m[0])) continue;
    out.push({
      index: m.index!,
      tag: m[0],
      remove: /\btools:node\s*=\s*["']remove["']/.test(m[0]),
    });
  }
  return out;
}

export function addPermission(xml: string, perm: string): string {
  const tags = permissionTags(xml, perm);
  if (tags.some((t) => !t.remove)) return xml;
  // Drop an existing tools:node="remove" for the same permission first (whole line when it is alone on it).
  for (const t of tags.reverse()) {
    const lineStart = xml.lastIndexOf('\n', t.index - 1) + 1;
    const end = t.index + t.tag.length;
    const nl = xml.indexOf('\n', end);
    const lineEnd = nl === -1 ? xml.length : nl + 1;
    const alone =
      !xml.slice(lineStart, t.index).trim() && !xml.slice(end, lineEnd).trim();
    xml = alone
      ? xml.slice(0, lineStart) + xml.slice(lineEnd)
      : xml.slice(0, t.index) + xml.slice(end);
  }
  const { index, indent } = insertionPoint(xml);
  return (
    xml.slice(0, index) +
    `${indent}<uses-permission android:name="${perm}" />\n` +
    xml.slice(index)
  );
}

export function removePermission(xml: string, perm: string): string {
  const tags = permissionTags(xml, perm);
  if (tags.some((t) => t.remove)) return xml;
  xml = ensureToolsNs(xml);
  const line = `<uses-permission android:name="${perm}" tools:node="remove" />`;
  const own = permissionTags(xml, perm).find((t) => t.tag.endsWith('/>'));
  if (own)
    return (
      xml.slice(0, own.index) + line + xml.slice(own.index + own.tag.length)
    );
  const { index, indent } = insertionPoint(xml);
  return xml.slice(0, index) + `${indent}${line}\n` + xml.slice(index);
}

export function editExpoList(
  json: string,
  listKey: 'permissions' | 'blockedPermissions',
  perm: string
): string {
  const indentMatch = /^[ \t]+(?=")/m.exec(json);
  const indent = indentMatch ? indentMatch[0] : '  ';
  const data = JSON.parse(json);
  const exp = data.expo ?? data;
  exp.android = exp.android ?? {};
  const list: string[] = Array.isArray(exp.android[listKey])
    ? exp.android[listKey]
    : [];
  const short = perm.replace(/^android\.permission\./, '');
  if (!list.includes(perm) && !list.includes(short)) list.push(perm);
  exp.android[listKey] = list;
  if (
    listKey === 'permissions' &&
    Array.isArray(exp.android.blockedPermissions)
  ) {
    exp.android.blockedPermissions = exp.android.blockedPermissions.filter(
      (p: string) => p !== perm && p !== short
    );
  }
  return JSON.stringify(data, null, indent) + (json.endsWith('\n') ? '\n' : '');
}
