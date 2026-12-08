/**
 * The raw DiagnosisReport as JSON (what the CLI, telemetry and your support
 * tickets get), plus a button that writes it to logcat as PD_RESULT lines.
 */
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip, usePalette } from '../chrome';
import {
  diagnose,
  getLastReport,
  type CustomProfile,
  type DiagnosisReport,
  type Profile,
} from 'react-native-push-doctor';
import { miuiProbe } from 'react-native-push-doctor-miui';
import { makeEmitter, onAutomation } from '../automation';
import { DEFAULT_CHANNELS } from '../config';

type View_ = 'summary' | 'items' | 'full';

export function RawReportScreen({
  profile,
}: {
  profile: Profile | CustomProfile;
}) {
  const c = usePalette();
  const [report, setReport] = useState<DiagnosisReport | null>(getLastReport());
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<View_>('summary');
  const [auto, setAuto] = useState<string | null>(null);

  const run = useCallback(() => {
    setError(null);
    diagnose({
      profile,
      channels: DEFAULT_CHANNELS,
      probes: [miuiProbe({ reportProbeFailures: true })],
    })
      .then(setReport)
      .catch((e: Error) => setError(e.message));
  }, [profile]);

  useEffect(run, [run]);
  useEffect(
    () =>
      onAutomation((s) =>
        setAuto(
          `${s.cmd} (${s.run}): ${s.phase}${s.message ? ` · ${s.message}` : ''}`
        )
      ),
    []
  );

  const shown =
    report === null
      ? null
      : mode === 'full'
        ? report
        : mode === 'items'
          ? report.items.map((i) => ({
              id: i.id,
              subject: i.subject,
              status: i.status,
              severity: i.severity,
              confidence: i.confidence,
              evidence: i.evidence,
              fix: i.fix
                ? {
                    kind: i.fix.kind,
                    candidates: i.fix.candidates,
                    available: i.fix.available,
                  }
                : undefined,
            }))
          : { ...report, items: `${report.items.length} items` };

  return (
    <View style={styles.flex}>
      <View style={styles.bar}>
        {(['summary', 'items', 'full'] as const).map((m) => (
          <Chip key={m} label={m} on={mode === m} onPress={() => setMode(m)} />
        ))}
        <Chip label="Re-run" onPress={run} />
        <Chip
          label="Log to logcat"
          onPress={() =>
            report &&
            makeEmitter(`ui${Date.now().toString(36)}`)('report', report)
          }
          testID="raw-log"
        />
      </View>
      {auto ? (
        <Text style={[styles.auto, { color: c.accentText }]}>
          Automation: {auto}
        </Text>
      ) : null}
      {error ? (
        <Text style={[styles.error, { color: c.critical }]}>{error}</Text>
      ) : null}
      <ScrollView contentContainerStyle={styles.content}>
        <Text
          selectable
          style={[styles.mono, { color: c.text }]}
          testID="raw-json"
        >
          {shown === null
            ? 'Running diagnose()…'
            : JSON.stringify(shown, null, 2)}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  content: { padding: 12 },
  mono: { fontFamily: 'monospace', fontSize: 12, lineHeight: 17 },
  auto: { paddingHorizontal: 12 },
  error: { paddingHorizontal: 12 },
});
