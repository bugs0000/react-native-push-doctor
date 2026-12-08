/**
 * Pure helpers for scripts/verify-on-device.mjs (no adb, no fs): build the
 * `am start` / `cmd package resolve-activity` argument lists, quote them for
 * the device shell, parse adb output and turn outcomes into verified[]
 * records. Unit-tested in src/__tests__/verify-core.test.ts. MIT.
 *
 * Why quoting matters: `adb shell <args...>` joins its arguments with spaces
 * and hands ONE string to the device's /system/bin/sh. An unquoted
 * `Settings$AppOpsDetailsActivity` would be expanded by that shell.
 */
'use strict';

/** Quote one argument for the device's POSIX sh (single quotes). */
function shQuote(arg) {
  const s = String(arg);
  if (s !== '' && /^[A-Za-z0-9_./:=@%+,-]+$/.test(s)) return s;
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Join argv into one device-shell command line. */
function shJoin(argv) {
  return argv.map(shQuote).join(' ');
}

function fill(value, pkg, channelId) {
  return String(value).split('{package}').join(pkg).split('{channelId}').join(channelId || 'default');
}

/**
 * Intent arguments shared by `am start` and `cmd package resolve-activity`.
 * Returns { args } or { skip: reason } when the intent cannot be expressed
 * with `am` (bundle extras) or needs a separate lookup (launchPackage).
 */
function intentArgs(intent, pkg, channelId) {
  const args = [];
  if (intent.launchPackage) return { launchPackage: fill(intent.launchPackage, pkg, channelId) };
  if (intent.action) args.push('-a', intent.action);
  for (const c of intent.categories || []) args.push('-c', c);
  if (intent.data !== undefined) args.push('-d', fill(intent.data, pkg, channelId));
  for (const e of intent.extras || []) {
    switch (e.type) {
      case 'string':
        args.push('--es', e.key, fill(e.value, pkg, channelId));
        break;
      case 'boolean':
        args.push('--ez', e.key, e.value ? 'true' : 'false');
        break;
      case 'int':
        args.push('--ei', e.key, String(e.value));
        break;
      case 'long':
        args.push('--el', e.key, String(e.value));
        break;
      case 'string-array':
        if (e.value.some((v) => String(v).includes(','))) return { skip: `string-array extra ${e.key} contains a comma` };
        args.push('--esa', e.key, e.value.map((v) => fill(v, pkg, channelId)).join(','));
        break;
      case 'string-array-list':
        if (e.value.some((v) => String(v).includes(','))) return { skip: `string-array-list extra ${e.key} contains a comma` };
        args.push('--esal', e.key, e.value.map((v) => fill(v, pkg, channelId)).join(','));
        break;
      case 'bundle':
        return { skip: `bundle extra ${e.key} cannot be passed with am start` };
      default:
        return { skip: `unknown extra type ${e.type}` };
    }
  }
  if ((intent.flags || []).length) return { skip: `intent flags ${intent.flags.join(',')} not mapped for am` };
  if (intent.component) args.push('-n', `${intent.component.package}/${intent.component.class}`);
  const foreign = foreignAppPackage(args, pkg);
  if (foreign) return { skip: `targets app package ${foreign}; only --package ${pkg} may be acted on` };
  return { args };
}

/** argv (device side) for `am start -W`. */
function amStartArgv(intent, pkg, channelId) {
  const r = intentArgs(intent, pkg, channelId);
  if (!r.args) return r;
  return { argv: ['am', 'start', '-W', ...r.args] };
}

/** argv for resolution (a hint only, never a gate). */
function resolveArgv(intent, pkg, channelId) {
  const r = intentArgs(intent, pkg, channelId);
  if (r.launchPackage) {
    return { argv: ['cmd', 'package', 'resolve-activity', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', r.launchPackage] };
  }
  if (!r.args) return r;
  return { argv: ['cmd', 'package', 'resolve-activity', '--brief', ...r.args] };
}

/** Last "pkg/cls" line of `resolve-activity --brief`, or null. */
function parseResolve(out) {
  const lines = String(out).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.some((l) => /No activity found/i.test(l))) return null;
  const last = lines[lines.length - 1];
  return last && /^[\w.]+\/[\w.$]+$/.test(last) ? last : null;
}

/** Classify `am start -W` output. */
function parseAmStart(out) {
  const s = String(out);
  if (/SecurityException/.test(s) || /Permission Denial/.test(s)) {
    const m = s.match(/(java\.lang\.SecurityException[^\n]*|Permission Denial[^\n]*)/);
    return { outcome: 'security-exception', detail: m ? m[1].trim() : 'SecurityException' };
  }
  if (/unable to resolve Intent/i.test(s) || /does not exist/i.test(s) || /Error type 3/.test(s) || /No Activity found/i.test(s)) {
    const m = s.match(/(Error[^\n]*)/);
    return { outcome: 'not-found', detail: m ? m[1].trim() : 'not found' };
  }
  if (/Status:\s*ok/i.test(s) || /^Starting: Intent/m.test(s)) {
    const act = s.match(/Activity:\s*(\S+)/);
    return { outcome: 'launched', detail: act ? act[1] : '' };
  }
  if (/Error/i.test(s) || /Exception/.test(s)) {
    const m = s.match(/([^\n]*(?:Error|Exception)[^\n]*)/);
    return { outcome: 'error', detail: m ? m[1].trim() : 'error' };
  }
  return { outcome: 'unknown', detail: s.trim().slice(0, 200) };
}

/** Focused "pkg/cls" from `dumpsys window` (mCurrentFocus, else mFocusedApp). */
function parseFocus(out) {
  const s = String(out);
  const cur = s.match(/mCurrentFocus=Window\{[^}]*?\s(\S+\/\S+?)\}/);
  if (cur) return cur[1];
  const app = s.match(/mFocusedApp=.*?\s(\S+\/\S+?)[\s}]/);
  return app ? app[1] : null;
}

/** Parse `adb shell getprop` into a record. */
function parseGetprop(out) {
  const props = {};
  for (const line of String(out).split(/\r?\n/)) {
    const m = line.match(/^\[([^\]]+)\]:\s*\[(.*)\]\s*$/);
    if (m) props[m[1]] = m[2];
  }
  return props;
}

/** Expand ".Cls" focus shorthand to a full class name. */
function expandFocus(focus) {
  if (!focus) return null;
  const [p, c] = focus.split('/');
  return c && c.startsWith('.') ? `${p}/${p}${c}` : focus;
}

/**
 * Decide the verified[] result for one attempt.
 *  - opened: am said ok AND the focused window belongs to the target package
 *    (for components / launchPackage) or to any non-launcher package (actions).
 *  - failed: not-found / security-exception.
 *  - null: inconclusive (skipped, error, focus unknown) -> no record.
 * "wrong-page" is a HUMAN judgement (e.g. Samsung "Sleeping" vs "Never
 * sleeping"): the reviewer edits the results file before --apply.
 */
function classify(intent, amResult, focus, launcherPackages = []) {
  if (!amResult) return null;
  if (amResult.outcome === 'security-exception' || amResult.outcome === 'not-found') return 'failed';
  if (amResult.outcome !== 'launched') return null;
  const f = expandFocus(focus);
  if (!f) return null;
  const focusPkg = f.split('/')[0];
  const target = (intent.component && intent.component.package) || intent.launchPackage;
  if (target) return focusPkg === target ? 'opened' : null;
  return launcherPackages.includes(focusPkg) ? null : 'opened';
}

/**
 * Build a Verification record (schema: dataset.schema.json $defs/verification).
 * `am start` runs as the shell uid, not as an app: an app may still get a
 * SecurityException where shell succeeded (and the other way round). Noted.
 */
function toVerification({ device, model, rom, romVersion, sdk, date, by, result, page, note }) {
  const rec = { device, rom, romVersion: romVersion || '', sdk, date, by, result };
  if (model) rec.model = model;
  if (page) rec.page = page;
  rec.note = ['adb am start (shell uid, not an app uid)', note].filter(Boolean).join('; ');
  return rec;
}

/** Merge new records into verified.json content, de-duplicated. */
function mergeVerified(existing, additions) {
  const out = { ...(existing || {}), records: { ...((existing && existing.records) || {}) } };
  for (const [id, recs] of Object.entries(additions)) {
    const cur = out.records[id] ? [...out.records[id]] : [];
    for (const r of recs) {
      const dup = cur.some((x) => x.device === r.device && x.date === r.date && x.by === r.by && x.result === r.result && x.romVersion === r.romVersion);
      if (!dup) cur.push(r);
    }
    out.records[id] = cur;
  }
  return out;
}

/**
 * The ONE app this tool may act on is the --package app. An intent that names another
 * app package (data "package:<x>", or a string extra whose key mentions package/pkg) is
 * refused, whatever the dataset says. Settings screens of the OEM (the -n component) are
 * what we open, so they are not "app packages" here.
 */
function foreignAppPackage(args, pkg) {
  for (let i = 0; i < args.length - 1; i++) {
    const flag = args[i];
    const v = String(args[i + 1]);
    if (flag === '-d' && /^package:/i.test(v) && v.slice(8) !== pkg) return v.slice(8);
    if (flag === '--es' && i + 2 < args.length && /package|pkg/i.test(v)) {
      const val = String(args[i + 2]);
      if (/^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/.test(val) && val !== pkg) return val;
    }
  }
  return null;
}

/** Glob (only * and ?) -> anchored, case-insensitive RegExp. */
function globToRegExp(glob) {
  const body = String(glob)
    .split('')
    .map((ch) => (ch === '*' ? '.*' : ch === '?' ? '.' : ch.replace(/[\\^$.|+()[\]{}]/g, '\\$&')))
    .join('');
  return new RegExp(`^${body}$`, 'i');
}

/**
 * Deny list: every --deny-package <glob> plus PUSH_DOCTOR_VERIFY_DENY (comma-separated).
 * Empty by default; use it to keep a shared test phone's other apps off limits.
 */
function denyList(cliGlobs, envValue) {
  const fromEnv = String(envValue || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...(cliGlobs || []), ...fromEnv];
}

/** True when the package matches any deny glob. */
function isForbiddenPackage(pkg, deny = []) {
  return deny.some((g) => globToRegExp(g).test(String(pkg)));
}

module.exports = {
  shQuote,
  shJoin,
  intentArgs,
  amStartArgv,
  resolveArgv,
  parseResolve,
  parseAmStart,
  parseFocus,
  parseGetprop,
  expandFocus,
  classify,
  toVerification,
  mergeVerified,
  isForbiddenPackage,
  denyList,
  globToRegExp,
  foreignAppPackage,
};
