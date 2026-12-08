#!/usr/bin/env node
/**
 * verify-on-device: try every candidate intent of one maker on a connected
 * Android device over adb and record what happened. MIT.
 *
 *   node scripts/verify-on-device.mjs --package com.example.app [--serial X]
 *        [--maker xiaomi] [--purpose autostart] [--ids a,b] [--include-aosp]
 *        [--include-restricted] [--matching-only] [--settle-ms 1500]
 *        [--by "your-name"] [--out results.json] [--dry-run]
 *        [--deny-package <glob>]...   (also env PUSH_DOCTOR_VERIFY_DENY=a*,b*)
 *   node scripts/verify-on-device.mjs --apply results.json
 *
 * What it does per candidate (nothing else):
 *   1. `cmd package resolve-activity --brief ...`   (hint only)
 *   2. `am start -W ...`                            (opens the screen)
 *   3. `dumpsys window` -> focused window            (which screen is up)
 *   4. `input keyevent 3` (HOME)                     (leave the screen)
 * It never taps, never toggles a setting, never installs or clears anything.
 * It only ever acts on the --package app: an intent naming another app package is
 * skipped, and --deny-package globs refuse the run outright.
 *
 * Output: a results file (default verify-results/<serial>-<date>.json) with
 * one attempt per candidate and a proposed verified[] record (opened/failed),
 * or none when the attempt was inconclusive. A HUMAN reviews it: set
 * "review": "opened" | "failed" | "wrong-page" | "skip" on any attempt to
 * override (e.g. wrong-page when the screen opened but is not the promised
 * one). Then `--apply results.json` merges the records into
 * dataset-src/verified.json and rebuilds data/dataset.json.
 *
 * Caveat recorded in every record: `am start` runs as the shell uid (2000),
 * not as an app. A screen guarded by a signature permission may open from adb
 * and still throw SecurityException for an app (and vice versa).
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const core = require('./verify-core.cjs');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const HELP = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0];

function parseArgs(argv) {
  const o = { settleMs: 1500, includeAosp: false, includeRestricted: false, dryRun: false, matchingOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    switch (a) {
      case '--package': o.package = next(); break;
      case '--deny-package': (o.deny ??= []).push(next()); break;
      case '--serial': o.serial = next(); break;
      case '--maker': o.maker = next(); break;
      case '--purpose': o.purpose = next(); break;
      case '--ids': o.ids = next().split(',').map((s) => s.trim()).filter(Boolean); break;
      case '--include-aosp': o.includeAosp = true; break;
      case '--include-restricted': o.includeRestricted = true; break;
      case '--matching-only': o.matchingOnly = true; break;
      case '--settle-ms': o.settleMs = Number(next()); break;
      case '--by': o.by = next(); break;
      case '--out': o.out = next(); break;
      case '--dry-run': o.dryRun = true; break;
      case '--apply': o.apply = next(); break;
      case '--rom': o.rom = next(); break;
      case '--rom-version': o.romVersion = next(); break;
      case '--sdk': o.sdk = Number(next()); break;
      case '-h': case '--help': o.help = true; break;
      default: throw new Error(`unknown argument ${a}`);
    }
  }
  return o;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(serial, args, timeout = 20000) {
  const full = [...(serial ? ['-s', serial] : []), ...args];
  return new Promise((res) => {
    execFile('adb', full, { timeout, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      res({ code: err ? (err.code ?? 1) : 0, out: `${stdout ?? ''}${stderr ?? ''}` });
    });
  });
}
/** Run one device-side argv through `adb shell` with device-shell quoting. */
const shell = (serial, argv, timeout) => adb(serial, ['shell', core.shJoin(argv)], timeout);

function loadDataset() {
  return JSON.parse(readFileSync(join(root, 'data/dataset.json'), 'utf8'));
}

function findMakerKey(ds, brand, manufacturer) {
  const lc = (s) => String(s ?? '').toLowerCase();
  const entries = Object.entries(ds.makers);
  for (const [k, m] of entries) if (m.aliases.brands.map(lc).includes(lc(brand))) return k;
  for (const [k, m] of entries) if (m.aliases.manufacturers.map(lc).includes(lc(manufacturer))) return k;
  return null;
}

/**
 * Coarse --matching-only filter: roms + sdk bounds only (ROM version and region
 * bounds are ignored on purpose: a device run should try more, not less).
 */
function matches(c, d) {
  if (c.roms?.length && !c.roms.includes(d.rom)) return false;
  if (c.minSdk !== undefined && d.sdk < c.minSdk) return false;
  if (c.maxSdk !== undefined && d.sdk > c.maxSdk) return false;
  return true;
}

async function detectRomInfo(build, props) {
  // Node >= 22.18 strips TypeScript types natively; older Node: pass --rom/--rom-version.
  let detectRom;
  try {
    ({ detectRom } = await import('../src/rom.ts'));
  } catch (e) {
    throw new Error(`cannot load src/rom.ts (${e.message}); use Node >= 22.18 or pass --rom <id> [--rom-version x.y]`);
  }
  return detectRom(build, props);
}

function pickCandidates(ds, makerKey, o, device) {
  const list = [];
  const maker = ds.makers[makerKey];
  if (maker) for (const c of maker.candidates) list.push({ ...c, origin: 'oem' });
  if (o.includeAosp) for (const c of ds.aosp.candidates) list.push({ ...c, origin: 'aosp' });
  return list.filter((c) => {
    if (o.ids && !o.ids.includes(c.id)) return false;
    if (o.purpose && c.purpose !== o.purpose) return false;
    if (c.requires && !o.includeRestricted) return false;
    if (o.matchingOnly && device && !matches(c, device)) return false;
    return true;
  });
}

async function run(o) {
  if (!o.package) throw new Error('--package <installed app id> is required (fills {package} in intents)');
  const deny = core.denyList(o.deny, process.env.PUSH_DOCTOR_VERIFY_DENY);
  if (core.isForbiddenPackage(o.package, deny)) throw new Error(`refusing to use ${o.package}: this package is off limits for device runs`);
  const ds = loadDataset();

  if (o.dryRun) {
    if (!o.maker) throw new Error('--dry-run needs --maker (no device is touched)');
    const device = o.rom ? { rom: o.rom, sdk: o.sdk ?? 99 } : null;
    const cands = pickCandidates(ds, o.maker, o, device);
    for (const c of cands) {
      const am = core.amStartArgv(c.intent, o.package);
      console.log(`${c.id}\n  ${am.argv ? `adb shell ${core.shJoin(am.argv)}` : `SKIP (${am.skip ?? `launch ${am.launchPackage}`})`}`);
    }
    console.log(`\n${cands.length} candidate(s), dry run: nothing was sent to a device.`);
    return;
  }

  const devs = await adb(o.serial, ['get-state']);
  if (devs.code !== 0 || !/device/.test(devs.out)) throw new Error(`no device ready: ${devs.out.trim()}`);
  const serial = o.serial ?? (await adb(undefined, ['get-serialno'])).out.trim();

  const props = core.parseGetprop((await shell(serial, ['getprop'])).out);
  const build = {
    brand: props['ro.product.brand'] ?? '',
    manufacturer: props['ro.product.manufacturer'] ?? '',
    model: props['ro.product.model'] ?? '',
    display: props['ro.build.display.id'] ?? '',
    sdkInt: Number(props['ro.build.version.sdk'] ?? 0),
  };
  const romInfo = o.rom ? { rom: o.rom, romVersion: o.romVersion ?? '', matchedBy: 'flag' } : await detectRomInfo(build, props);
  const makerKey = o.maker ?? findMakerKey(ds, build.brand, build.manufacturer);
  if (!makerKey) throw new Error(`no dataset maker for brand=${build.brand} manufacturer=${build.manufacturer}; pass --maker`);

  const installed = (await shell(serial, ['pm', 'path', o.package])).out;
  if (!/package:/.test(installed)) throw new Error(`${o.package} is not installed on ${serial}`);

  const homeOut = (await shell(serial, ['cmd', 'package', 'resolve-activity', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.HOME'])).out;
  const home = core.parseResolve(homeOut);
  const launchers = home ? [home.split('/')[0]] : [];

  const device = { rom: romInfo.rom, sdk: build.sdkInt };
  const cands = pickCandidates(ds, makerKey, o, device);
  const date = new Date().toISOString().slice(0, 10);
  const by = o.by ?? 'verify-on-device';
  const deviceLabel = `${build.brand} ${build.model}`.trim();
  console.log(`device ${deviceLabel} sdk ${build.sdkInt} rom ${romInfo.rom} ${romInfo.romVersion || '?'} -> maker ${makerKey}, ${cands.length} candidate(s)`);

  const attempts = [];
  for (const c of cands) {
    const a = { id: c.id, purpose: c.purpose, origin: c.origin };
    let intent = c.intent;
    if (intent.launchPackage) {
      const r = core.parseResolve((await shell(serial, core.resolveArgv(intent, o.package).argv)).out);
      a.resolved = r;
      if (!r) {
        a.outcome = 'not-found';
        a.proposed = 'failed';
      } else {
        intent = { component: { package: r.split('/')[0], class: r.split('/')[1] } };
      }
    } else {
      const rv = core.resolveArgv(intent, o.package);
      if (rv.argv) a.resolved = core.parseResolve((await shell(serial, rv.argv)).out);
    }
    if (!a.outcome) {
      const am = core.amStartArgv(intent, o.package);
      if (!am.argv) {
        a.outcome = 'skipped';
        a.detail = am.skip;
        a.proposed = null;
      } else {
        a.command = `adb shell ${core.shJoin(am.argv)}`;
        const res = await shell(serial, am.argv, 30000);
        const parsed = core.parseAmStart(res.out);
        await sleep(o.settleMs);
        const focus = core.expandFocus(core.parseFocus((await shell(serial, ['dumpsys', 'window', 'windows'])).out) ?? core.parseFocus((await shell(serial, ['dumpsys', 'window'])).out));
        a.outcome = parsed.outcome === 'launched' && focus && launchers.includes(focus.split('/')[0]) ? 'launched-other' : parsed.outcome;
        a.detail = parsed.detail;
        a.focus = focus;
        a.proposed = core.classify(c.intent.launchPackage ? c.intent : intent, parsed, focus, launchers);
        await shell(serial, ['input', 'keyevent', '3']);
        await sleep(400);
      }
    }
    if (a.proposed) {
      a.record = core.toVerification({
        device: deviceLabel,
        model: build.model || undefined,
        rom: romInfo.rom,
        romVersion: romInfo.romVersion,
        sdk: build.sdkInt,
        date,
        by,
        result: a.proposed,
        page: a.focus ?? undefined,
        note: a.detail ? `am: ${a.outcome} ${a.detail}`.slice(0, 300) : undefined,
      });
    }
    console.log(`  ${a.outcome.padEnd(18)} ${a.proposed ?? '-'}\t${c.id}`);
    attempts.push(a);
  }

  const out = o.out ?? join(root, 'verify-results', `${serial.replace(/[^\w.-]/g, '_')}-${date}.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify({ tool: 'verify-on-device', datasetVersion: ds.datasetVersion, date, by, device: { serial, ...build }, rom: romInfo, maker: makerKey, package: o.package, attempts }, null, 2)}\n`);
  console.log(`\nwrote ${out}\nReview it (set "review" per attempt where needed), then: node scripts/verify-on-device.mjs --apply ${out}`);
}

async function apply(file) {
  const results = JSON.parse(readFileSync(resolve(file), 'utf8'));
  const additions = {};
  for (const a of results.attempts ?? []) {
    const review = a.review;
    if (review === 'skip') continue;
    if (!a.record && !review) continue;
    if (review && !['opened', 'failed', 'wrong-page'].includes(review)) throw new Error(`${a.id}: bad review "${review}"`);
    if (!a.record && review) throw new Error(`${a.id}: review given but the attempt has no record (inconclusive run); re-run it`);
    const rec = { ...a.record, ...(review ? { result: review } : {}) };
    (additions[a.id] ??= []).push(rec);
  }
  const vPath = join(root, 'dataset-src/verified.json');
  const cur = existsSync(vPath) ? JSON.parse(readFileSync(vPath, 'utf8')) : { records: {} };
  const merged = core.mergeVerified(cur, additions);
  writeFileSync(vPath, `${JSON.stringify(merged, null, 2)}\n`);
  const n = Object.values(additions).reduce((s, r) => s + r.length, 0);
  console.log(`merged ${n} record(s) for ${Object.keys(additions).length} candidate(s) into dataset-src/verified.json`);
  const b = await new Promise((res) => execFile(process.execPath, [join(root, 'scripts/build-dataset.mjs')], (err, so, se) => res({ err, out: so + se })));
  process.stdout.write(b.out);
  if (b.err) process.exit(1);
}

const o = parseArgs(process.argv.slice(2));
if (o.help) {
  console.log(HELP.replace(/^\/\*\*\n|^ \* ?/gm, ''));
} else {
  (o.apply ? apply(o.apply) : run(o)).catch((e) => {
    console.error(`✖ ${e.message}`);
    process.exit(1);
  });
}
