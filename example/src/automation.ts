/**
 * Hidden automation mode for device tests over adb.
 *
 * Trigger (deep link, no UI needed):
 *   adb shell am start -W -a android.intent.action.VIEW \
 *     -d "'pushdoctor-example://auto?cmd=diagnose&profile=chat&run=r1'" com.pushdoctor.example
 *
 * Every result is written to logcat (tag ReactNativeJS) as PD_RESULT lines
 * (see scripts/pd-protocol.js); scripts/pd-run.mjs sends the link, waits for
 * the "done" line and reassembles the JSON. Commands run one at a time.
 *
 * Commands (query parameters in brackets):
 *   env                       library + dataset version, platform
 *   diagnose                  [profile, channels, include, exclude, probes=miui|none, healthy=0]
 *   fix                       item=<id>[#subject] [recheckMs=30000, recheck=0, after=1, + diagnose params]
 *   fix-all                   every problem/unknown item with an available fix, in order [recheckMs=15000, status=problem]
 *   open                      purpose=<p>[,<p>...] [channelId]  -> openSettings()
 *   attest                    item=<id>[#subject] value=true|false  (then a fresh report)
 *   clear-attest              clearAttestations()
 *   miui                      ROM info, autostart + battery-saver state [open=autostart|batterySaver|appDetails]
 *   last                      getLastReport()
 */
import { Linking, Platform } from 'react-native';
import {
  LIBRARY_VERSION,
  attest,
  clearAttestations,
  diagnose,
  fix,
  getBundledDataset,
  getLastReport,
  itemKey,
  openSettings,
  type DiagnoseOptions,
  type DiagnosisItem,
  type FixResult,
} from 'react-native-push-doctor';
import {
  getMiuiAutostartState,
  getMiuiBatterySaverState,
  getMiuiRomInfo,
  miuiProbe,
  openMiuiSettings,
  type MiuiSettingsTarget,
} from 'react-native-push-doctor-miui';
import { encode } from '../scripts/pd-protocol';
import { parseChannels, resolveProfile } from './config';

export const AUTOMATION_SCHEME = 'pushdoctor-example:';
export const AUTOMATION_HOST = 'auto';

export type Params = Record<string, string>;

/** Parse `pushdoctor-example://auto?a=1&b=2`. Returns null for any other URL. */
export function parseAutomationUrl(
  url: string | null | undefined
): Params | null {
  if (!url) {
    return null;
  }
  const m = /^pushdoctor-example:\/\/auto\/?(?:\?(.*))?$/.exec(url.trim());
  if (!m) {
    return null;
  }
  const params: Params = {};
  for (const pair of (m[1] ?? '').split('&')) {
    if (!pair) {
      continue;
    }
    const eq = pair.indexOf('=');
    const k = decodeURIComponent(
      (eq < 0 ? pair : pair.slice(0, eq)).replace(/\+/g, ' ')
    );
    const v =
      eq < 0 ? '' : decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, ' '));
    params[k] = v;
  }
  return params;
}

const list = (v?: string) =>
  v
    ? v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;
const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : d;
};

/** Diagnose options from link parameters. */
export function diagnoseOptions(p: Params): DiagnoseOptions {
  const o: DiagnoseOptions = {
    profile: resolveProfile(p.profile ?? 'chat'),
    channels: parseChannels(p.channels),
    probes:
      p.probes === 'none' ? [] : [miuiProbe({ reportProbeFailures: true })],
  };
  const include = list(p.include);
  const exclude = list(p.exclude);
  if (include) {
    o.include = include;
  }
  if (exclude) {
    o.exclude = exclude;
  }
  if (p.healthy === '0') {
    o.includeHealthy = false;
  }
  if (p.exact !== undefined) {
    o.usesExactAlarms = p.exact === '1';
  }
  if (p.fsi !== undefined) {
    o.usesFullScreenIntent = p.fsi === '1';
  }
  return o;
}

type Emit = (kind: string, payload: unknown) => void;

export function makeEmitter(
  run: string,
  log: (line: string) => void = console.log
): Emit {
  let seq = 0;
  return (kind, payload) => {
    for (const line of encode({ run, seq: seq++, kind, payload })) {
      log(line);
    }
  };
}

function findItem(items: readonly DiagnosisItem[], ref: string) {
  const [id, subject] = ref.split('#');
  return items.find(
    (it) => it.id === id && (subject === undefined || it.subject === subject)
  );
}

/** Run one command. Throws on bad input; the caller emits "error". */
export async function runCommand(p: Params, emit: Emit): Promise<void> {
  const cmd = p.cmd ?? 'diagnose';
  switch (cmd) {
    case 'env': {
      const ds = getBundledDataset();
      emit('env', {
        libraryVersion: LIBRARY_VERSION,
        platform: Platform.OS,
        osVersion: Platform.Version,
        datasetVersion: ds.datasetVersion,
        datasetSchema: ds.schemaVersion,
        hermes:
          typeof (globalThis as { HermesInternal?: unknown }).HermesInternal !==
          'undefined',
      });
      return;
    }
    case 'diagnose': {
      emit('report', await diagnose(diagnoseOptions(p)));
      return;
    }
    case 'last': {
      emit('report', getLastReport());
      return;
    }
    case 'fix': {
      if (!p.item) {
        throw new Error('fix needs item=<id>[#subject]');
      }
      const report = await diagnose(diagnoseOptions(p));
      const item = findItem(report.items, p.item);
      if (!item) {
        throw new Error(
          `no item ${p.item} in the report (ids: ${report.items.map(itemKey).join(', ')})`
        );
      }
      emit('fix-start', {
        item: itemKey(item),
        status: item.status,
        fix: item.fix ?? null,
      });
      const result = await fix(item, {
        recheck: p.recheck !== '0',
        recheckTimeoutMs: num(p.recheckMs, 30000),
        ...(p.channelId ? { channelId: p.channelId } : {}),
      });
      emit('fix', result);
      if (p.after === '1') {
        emit('report', await diagnose(diagnoseOptions(p)));
      }
      return;
    }
    case 'fix-all': {
      const report = await diagnose(diagnoseOptions(p));
      const statuses = list(p.status) ?? ['problem', 'unknown'];
      const targets = report.items.filter(
        (it) =>
          statuses.includes(it.status) && it.fix && it.fix.available !== false
      );
      emit(
        'fix-plan',
        targets.map((it) => ({
          item: itemKey(it),
          kind: it.fix!.kind,
          candidates: it.fix!.candidates ?? [],
        }))
      );
      const results: FixResult[] = [];
      for (const it of targets) {
        emit('fix-start', {
          item: itemKey(it),
          status: it.status,
          fix: it.fix ?? null,
        });
        const r = await fix(it, {
          recheck: p.recheck !== '0',
          recheckTimeoutMs: num(p.recheckMs, 15000),
        });
        results.push(r);
        emit('fix', r);
      }
      emit(
        'fix-summary',
        results.map((r) => ({
          item: r.subject ? `${r.itemId}#${r.subject}` : r.itemId,
          opened: r.opened?.candidateId ?? null,
          kind: r.opened?.kind ?? null,
          stateChanged: r.stateChanged,
        }))
      );
      return;
    }
    case 'open': {
      const purposes = list(p.purpose);
      if (!purposes?.length) {
        throw new Error('open needs purpose=<purpose>[,<purpose>]');
      }
      // openSettings() needs a device report first.
      await diagnose(diagnoseOptions(p));
      emit(
        'open',
        await openSettings(
          purposes as never,
          p.channelId ? { channelId: p.channelId } : {}
        )
      );
      return;
    }
    case 'attest': {
      if (!p.item || (p.value !== 'true' && p.value !== 'false')) {
        throw new Error(
          'attest needs item=<id>[#subject] and value=true|false'
        );
      }
      const report = await diagnose(diagnoseOptions(p));
      const item = findItem(report.items, p.item);
      if (!item) {
        throw new Error(`no item ${p.item} in the report`);
      }
      await attest(item, p.value === 'true');
      emit('report', await diagnose(diagnoseOptions(p)));
      return;
    }
    case 'clear-attest': {
      await clearAttestations();
      emit('ok', { cleared: true });
      return;
    }
    case 'miui': {
      const [rom, autostart, battery] = await Promise.all([
        getMiuiRomInfo(),
        getMiuiAutostartState(),
        getMiuiBatterySaverState(),
      ]);
      const probeItems = await (async () => {
        const report = await diagnose({
          ...diagnoseOptions(p),
          include: ['oem.*', 'probe.*'],
        });
        return report.items.filter(
          (it) =>
            it.id.startsWith('oem.autostart') || it.id.startsWith('probe.')
        );
      })();
      emit('miui', { rom, autostart, battery, probeItems });
      if (p.open) {
        emit('miui-open', await openMiuiSettings(p.open as MiuiSettingsTarget));
      }
      return;
    }
    default:
      throw new Error(`unknown cmd "${cmd}"`);
  }
}

export type AutomationListener = (state: {
  run: string;
  cmd: string;
  phase: 'running' | 'done' | 'error';
  message?: string;
}) => void;

const listeners = new Set<AutomationListener>();
export function onAutomation(l: AutomationListener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

let queue: Promise<void> = Promise.resolve();
let counter = 0;

/** Queue the command carried by a deep link. Returns false when the URL is not an automation link. */
export function handleAutomationUrl(
  url: string | null | undefined,
  log?: (line: string) => void
): boolean {
  const p = parseAutomationUrl(url);
  if (!p) {
    return false;
  }
  const run = p.run || `a${Date.now().toString(36)}${(counter++).toString(36)}`;
  const cmd = p.cmd ?? 'diagnose';
  const emit = makeEmitter(run, log);
  queue = queue.then(async () => {
    const t0 = Date.now();
    listeners.forEach((l) => l({ run, cmd, phase: 'running' }));
    emit('ack', { cmd, params: p });
    try {
      await runCommand(p, emit);
      emit('done', { cmd, ok: true, ms: Date.now() - t0 });
      listeners.forEach((l) => l({ run, cmd, phase: 'done' }));
    } catch (e) {
      const err = e as { message?: string; code?: string };
      emit('error', {
        cmd,
        message: err?.message ?? String(e),
        code: err?.code ?? null,
      });
      emit('done', { cmd, ok: false, ms: Date.now() - t0 });
      listeners.forEach((l) =>
        l({ run, cmd, phase: 'error', message: err?.message })
      );
    }
  });
  return true;
}

/** Start listening: the launch link plus every later link (singleTask -> onNewIntent). */
export function startAutomation(): () => void {
  Linking.getInitialURL()
    .then((u) => {
      handleAutomationUrl(u);
    })
    .catch(() => undefined);
  const sub = Linking.addEventListener('url', ({ url }) => {
    handleAutomationUrl(url);
  });
  // One marker line so scripts know the JS bundle is up.
  makeEmitter('ready')('ready', {
    libraryVersion: LIBRARY_VERSION,
    platform: Platform.OS,
  });
  return () => sub.remove();
}
