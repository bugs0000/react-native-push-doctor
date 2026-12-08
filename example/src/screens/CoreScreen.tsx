/**
 * The core API with no UI kit: useDiagnosis() -> ranked items -> fix() one
 * tap -> automatic re-check on return; attest() for unreadable OEM switches;
 * openSettings(purpose) for any dataset screen; the MIUI add-on API.
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  itemKey,
  openSettings,
  useDiagnosis,
  type CustomProfile,
  type DiagnosisItem,
  type Profile,
} from 'react-native-push-doctor';
import {
  getMiuiAutostartState,
  getMiuiRomInfo,
  miuiProbe,
  openMiuiAutostartSettings,
} from 'react-native-push-doctor-miui';
import type { HealthColors } from 'react-native-push-doctor/ui';
import { usePalette } from '../chrome';
import { DEFAULT_CHANNELS } from '../config';

const statusColor = (
  c: HealthColors
): Record<DiagnosisItem['status'], string> => ({
  problem: c.critical,
  unknown: c.high,
  ok: c.ok,
  not_applicable: c.textMuted,
});

/** A few dataset purposes to open directly (openSettings). */
const PURPOSES = [
  'notifications',
  'battery-optimization',
  'battery-usage-detail',
  'autostart',
  'app-details',
] as const;

// Per-call probe (the global registry from App.tsx also has it; de-duplicated by id).
const PROBES = [miuiProbe({ reportProbeFailures: true })];

function ItemRow({
  item,
  busy,
  onFix,
  onAttest,
}: {
  item: DiagnosisItem;
  busy: boolean;
  onFix: () => void;
  onAttest: (v: boolean) => void;
}) {
  const c = usePalette();
  const styles = useStyles(c);
  const canFix =
    item.fix && item.fix.available !== false && item.status !== 'ok';
  return (
    <View style={styles.item} testID={`item-${itemKey(item)}`}>
      <Text style={[styles.status, { color: statusColor(c)[item.status] }]}>
        {item.status} · {item.severity} · {item.confidence}
        {item.attested
          ? ` · you said ${item.attested.value ? 'on' : 'off'}`
          : ''}
      </Text>
      <Text style={styles.title}>
        {item.title}
        {item.subject ? ` (${item.subject})` : ''}
      </Text>
      <Text style={styles.detail}>{item.detail}</Text>
      <Text style={styles.source}>
        {item.id} · {item.source.api}
      </Text>
      {item.fix && item.fix.available === false ? (
        <Text style={styles.source}>
          Fix unavailable: {item.fix.unavailableReason}
          {item.fix.requires ? ` (needs ${item.fix.requires})` : ''}
        </Text>
      ) : null}
      <View style={styles.row}>
        {canFix ? (
          <Pressable style={styles.button} onPress={onFix} disabled={busy}>
            <Text style={styles.buttonText}>
              {busy ? 'Opening…' : item.fix!.label}
            </Text>
          </Pressable>
        ) : null}
        {item.status === 'unknown' && item.category === 'oem' ? (
          <>
            <Pressable style={styles.ghost} onPress={() => onAttest(true)}>
              <Text style={styles.text}>It's on</Text>
            </Pressable>
            <Pressable style={styles.ghost} onPress={() => onAttest(false)}>
              <Text style={styles.text}>It's off</Text>
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

export function CoreScreen({ profile }: { profile: Profile | CustomProfile }) {
  const styles = useStyles(usePalette());
  const { report, loading, error, refresh, fix, fixing, lastFix, attest } =
    useDiagnosis({
      profile,
      channels: DEFAULT_CHANNELS,
      probes: PROBES,
    });
  const [note, setNote] = useState<string | null>(null);

  const run = (label: string, p: () => Promise<unknown>) => {
    setNote(`${label}…`);
    p()
      .then((r) => setNote(`${label}: ${JSON.stringify(r)}`))
      .catch((e: Error) => setNote(`${label} failed: ${e.message}`));
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {report ? (
        <Text style={styles.text} testID="summary">
          Score {report.score}/100 · {report.counts.problem} problems ·{' '}
          {report.counts.unknown} unknown · {report.device.manufacturer}{' '}
          {report.device.model} · {report.device.romName}{' '}
          {report.device.romVersion} · SDK {report.device.sdkInt} · dataset{' '}
          {report.datasetVersion} ({report.datasetSource})
        </Text>
      ) : null}
      <Pressable
        style={styles.button}
        onPress={() => {
          refresh().catch(() => undefined);
        }}
      >
        <Text style={styles.buttonText}>
          {loading ? 'Checking…' : 'Check again'}
        </Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error.message}</Text> : null}
      {lastFix ? (
        <Text style={styles.text} testID="last-fix">
          Last fix: {lastFix.itemId} →{' '}
          {lastFix.opened?.candidateId ?? 'nothing opened'} (
          {lastFix.opened?.kind ?? '-'}) ·{' '}
          {lastFix.stateChanged === true
            ? 'state changed'
            : lastFix.stateChanged === 'unknown'
              ? 'state unknown'
              : 'no change'}{' '}
          · {lastFix.attempts.length} attempts
        </Text>
      ) : null}
      {report?.items.map((it) => (
        <ItemRow
          key={itemKey(it)}
          item={it}
          busy={fixing === itemKey(it)}
          onFix={() => {
            fix(it).catch(() => undefined);
          }}
          onAttest={(v) => {
            attest(it, v).catch(() => undefined);
          }}
        />
      ))}

      <Text style={styles.h2}>Open a settings screen</Text>
      <View style={styles.row}>
        {PURPOSES.map((p) => (
          <Pressable
            key={p}
            style={styles.ghost}
            onPress={() => run(`open ${p}`, () => openSettings(p))}
          >
            <Text style={styles.text}>{p}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.h2}>
        Xiaomi add-on (react-native-push-doctor-miui)
      </Text>
      <View style={styles.row}>
        <Pressable
          style={styles.ghost}
          onPress={() => run('ROM', getMiuiRomInfo)}
        >
          <Text style={styles.text}>ROM info</Text>
        </Pressable>
        <Pressable
          style={styles.ghost}
          onPress={() => run('Autostart', () => getMiuiAutostartState())}
        >
          <Text style={styles.text}>Autostart state</Text>
        </Pressable>
        <Pressable
          style={styles.ghost}
          onPress={() =>
            run('Open autostart', () => openMiuiAutostartSettings())
          }
        >
          <Text style={styles.text}>Open autostart</Text>
        </Pressable>
      </View>
      {note ? (
        <Text selectable style={styles.mono} testID="core-note">
          {note}
        </Text>
      ) : null}
    </ScrollView>
  );
}

function useStyles(c: HealthColors) {
  return useMemo(() => makeStyles(c), [c]);
}

const makeStyles = (c: HealthColors) =>
  StyleSheet.create({
    content: { padding: 16, gap: 12, backgroundColor: c.bg },
    text: { color: c.text, fontSize: 14, lineHeight: 20 },
    h2: { fontSize: 17, fontWeight: '600', marginTop: 12, color: c.text },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    item: {
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      gap: 4,
    },
    status: { fontSize: 12, fontWeight: '600' },
    title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: c.text },
    detail: { fontSize: 14, lineHeight: 20, color: c.textMuted },
    source: { fontSize: 12, lineHeight: 16, color: c.textMuted },
    button: {
      alignSelf: 'flex-start',
      minHeight: 40,
      justifyContent: 'center',
      backgroundColor: c.accent,
      paddingHorizontal: 16,
      borderRadius: 10,
    },
    buttonText: { color: c.onAccent, fontWeight: '600' },
    ghost: {
      minHeight: 40,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    error: { color: c.critical },
    mono: { fontFamily: 'monospace', fontSize: 12, color: c.textMuted },
  });
