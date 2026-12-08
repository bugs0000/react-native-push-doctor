#!/usr/bin/env node
/**
 * pd-run: drive the example app's hidden automation mode over adb and save
 * the reassembled PD_RESULT payloads as JSON. MIT.
 *
 *   node example/scripts/pd-run.mjs <cmd> [key=value ...] [options]
 *
 *   node example/scripts/pd-run.mjs env
 *   node example/scripts/pd-run.mjs diagnose profile=chat --out results/01-baseline.json
 *   node example/scripts/pd-run.mjs fix item=android.battery.optimized recheckMs=20000 --back-after 4000
 *   node example/scripts/pd-run.mjs open purpose=battery-optimization --home-after 3000
 *   node example/scripts/pd-run.mjs decode saved-logcat.txt        (offline: rebuild payloads from a log file)
 *
 * Options
 *   --serial <s>        adb -s <s>
 *   --package <p>       default com.pushdoctor.example
 *   --out <file>        write { run, cmd, params, messages[] } as JSON (default: print a summary)
 *   --timeout <ms>      give up after this long (default 90000)
 *   --back-after <ms>   send BACK this long after the app opened a settings screen ("fix-start"/"open"),
 *                       so fix() sees the app return and re-checks (repeats for every fix in fix-all)
 *   --home-after <ms>   send HOME instead, then bring the app back with the launcher intent
 *
 * Only these adb commands are used: `logcat -T 1 -v raw -s ReactNativeJS:V`,
 * `shell am start` (the deep link / launcher), `shell input keyevent 4|3`.
 * It never installs, clears data, or changes any setting.
 */
import { spawn, execFile } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';

const require = createRequire(import.meta.url);
const { decode, parseLine } = require('./pd-protocol.js');

function usage(code) {
  const text = readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0];
  (code ? console.error : console.log)(text);
  process.exit(code);
}

const argv = process.argv.slice(2);
if (!argv.length || argv[0] === '-h' || argv[0] === '--help') usage(argv.length ? 0 : 2);

const opts = { pkg: 'com.pushdoctor.example', timeout: 90000 };
const params = {};
const cmd = argv[0];
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  const next = () => {
    const v = argv[++i];
    if (v === undefined) throw new Error(`${a} needs a value`);
    return v;
  };
  if (a === '--serial') opts.serial = next();
  else if (a === '--package') opts.pkg = next();
  else if (a === '--out') opts.out = next();
  else if (a === '--timeout') opts.timeout = Number(next());
  else if (a === '--back-after') opts.backAfter = Number(next());
  else if (a === '--home-after') opts.homeAfter = Number(next());
  else if (/^[\w-]+=/.test(a)) {
    const eq = a.indexOf('=');
    params[a.slice(0, eq)] = a.slice(eq + 1);
  } else if (cmd === 'decode' && !opts.file) opts.file = a;
  else throw new Error(`unknown argument ${a}`);
}

function save(result) {
  if (opts.out) {
    mkdirSync(dirname(opts.out), { recursive: true });
    writeFileSync(opts.out, JSON.stringify(result, null, 2) + '\n');
    console.log(`wrote ${opts.out}`);
  }
  for (const m of result.messages) {
    const p = m.payload;
    let line = `${m.kind}${m.complete ? '' : ' (INCOMPLETE)'}`;
    if (m.kind === 'report' && p) {
      line += ` score=${p.score} problems=${p.counts?.problem} unknown=${p.counts?.unknown} device=${p.device?.manufacturer} ${p.device?.model} ${p.device?.romName} ${p.device?.romVersion} sdk=${p.device?.sdkInt}`;
      for (const it of p.items ?? []) {
        if (it.status === 'problem' || it.status === 'unknown') {
          line += `\n    ${it.status.padEnd(8)} ${it.severity.padEnd(8)} ${it.id}${it.subject ? '#' + it.subject : ''}${it.attested ? ' attested=' + it.attested.value : ''}`;
        }
      }
    } else if (m.kind === 'fix' && p) {
      line += ` ${p.itemId}${p.subject ? '#' + p.subject : ''} opened=${p.opened?.candidateId ?? 'null'} (${p.opened?.kind ?? '-'}) stateChanged=${p.stateChanged} attempts=${(p.attempts ?? []).map((a) => `${a.candidateId}:${a.outcome}`).join(',')}`;
    } else {
      line += ' ' + JSON.stringify(p).slice(0, 400);
    }
    console.log('  ' + line);
  }
}

if (cmd === 'decode') {
  if (!opts.file) usage(2);
  const lines = readFileSync(opts.file, 'utf8').split('\n');
  save({ file: opts.file, messages: decode(lines) });
  process.exit(0);
}

const adbArgs = (args) => [...(opts.serial ? ['-s', opts.serial] : []), ...args];
const adb = (args) =>
  new Promise((res) => {
    execFile('adb', adbArgs(args), { timeout: 20000 }, (err, stdout, stderr) =>
      res({ code: err ? (err.code ?? 1) : 0, stdout: String(stdout), stderr: String(stderr) })
    );
  });

const run = params.run || `r${Date.now().toString(36)}`;
const query = Object.entries({ cmd, ...params, run })
  // encodeURIComponent keeps ' as is; escape it too because the URL is single-quoted below.
  .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`.replace(/'/g, '%27'))
  .join('&');
const url = `pushdoctor-example://auto?${query}`;

const lines = [];
let finished = false;
const logcat = spawn('adb', adbArgs(['logcat', '-T', '1', '-v', 'raw', '-s', 'ReactNativeJS:V']), {
  stdio: ['ignore', 'pipe', 'inherit'],
});
const rl = createInterface({ input: logcat.stdout });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function returnToApp() {
  if (opts.homeAfter !== undefined) {
    await sleep(opts.homeAfter);
    await adb(['shell', 'input', 'keyevent', '3']);
    await sleep(800);
    await adb(['shell', 'monkey', '-p', opts.pkg, '-c', 'android.intent.category.LAUNCHER', '1']);
  } else if (opts.backAfter !== undefined) {
    await sleep(opts.backAfter);
    await adb(['shell', 'input', 'keyevent', '4']);
  }
}

const done = new Promise((resolve) => {
  rl.on('line', (line) => {
    const m = parseLine(line);
    if (!m) return;
    if (m.run !== run) return;
    lines.push(line);
    if (m.i === m.n && (m.kind === 'fix-start' || m.kind === 'open' || m.kind === 'miui-open')) {
      void returnToApp();
    }
    if (m.kind === 'done' && m.i === m.n) {
      finished = true;
      resolve();
    }
  });
});

const timer = setTimeout(() => {
  console.error(`timeout after ${opts.timeout} ms (run ${run}); partial result follows`);
  logcat.kill();
  save({ run, cmd, params, url, timedOut: true, messages: decode(lines, { run }) });
  process.exit(1);
}, opts.timeout);

await sleep(400); // let logcat attach before the link is sent
// Single-quote the URL for the device shell ('&' would split the command).
const r = await adb(['shell', `am start -W -a android.intent.action.VIEW -d '${url}' ${opts.pkg}`]);
if (r.code !== 0 || /Error/.test(r.stdout + r.stderr)) {
  console.error(`am start failed:\n${r.stdout}${r.stderr}`);
}
await done;
clearTimeout(timer);
logcat.kill();
const messages = decode(lines, { run });
save({ run, cmd, params, url, finished, messages });
const last = messages.filter((m) => m.kind === 'done').pop();
process.exit(last?.payload?.ok ? 0 : 1);
