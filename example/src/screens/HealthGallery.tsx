/**
 * 2. Gallery: every screen state from fixed data (no device needed).
 * Uses useHealthScreen({ diagnosis }) through the screen's `diagnosis` prop
 * with a fake data source, so nothing native runs.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip } from '../chrome';
import type {
  DiagnosisItem,
  DiagnosisReport,
  FixResult,
  UseDiagnosisResult,
} from 'react-native-push-doctor';
import { NotificationHealthScreen } from 'react-native-push-doctor/ui';
import {
  androidProblems,
  androidUnknownOnly,
  iosAllGood,
  iosProblems,
} from '../fixtures/reports';

type Outcome = FixResult['stateChanged'];

function fake(
  report: DiagnosisReport | null,
  outcome: Outcome,
  extra: Partial<UseDiagnosisResult> = {}
): UseDiagnosisResult {
  return {
    report,
    loading: false,
    error: null,
    fixing: null,
    lastFix: null,
    refresh: async () => report,
    attest: async () => undefined,
    fix: async (it) => {
      const before = (
        typeof it === 'string' ? report?.items.find((i) => i.id === it) : it
      ) as DiagnosisItem;
      // Pretend the user spent 1.5 s in Settings.
      await new Promise<void>((r) => setTimeout(r, 1500));
      return {
        itemId: before.id,
        opened: { candidateId: 'demo', kind: 'oem' },
        attempts: [],
        stateChanged: outcome,
        before,
        durationMs: 1500,
      };
    },
    ...extra,
  };
}

const TABS = [
  'problems',
  'fixed',
  'still',
  'unknown',
  'loading',
  'error',
] as const;
const DATA = {
  'android': androidProblems,
  'android-unknown': androidUnknownOnly,
  'ios': iosProblems,
  'ios-good': iosAllGood,
} as const;

export function HealthGallery() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('problems');
  const [data, setData] = useState<keyof typeof DATA>('android');
  const report = useMemo(() => DATA[data](), [data]);
  const diagnosis = useMemo(() => {
    switch (tab) {
      case 'fixed':
        return fake(report, true);
      case 'still':
        return fake(report, false);
      case 'unknown':
        return fake(report, 'unknown');
      case 'loading':
        return fake(null, true, { loading: true });
      case 'error':
        return fake(null, true, {
          error: new Error(
            'react-native-push-doctor native module is not linked.'
          ),
        });
      default:
        return fake(report, true);
    }
  }, [tab, report]);

  return (
    <View style={styles.flex}>
      <View style={styles.bar}>
        {(Object.keys(DATA) as (keyof typeof DATA)[]).map((d) => (
          <Chip key={d} label={d} on={d === data} onPress={() => setData(d)} />
        ))}
      </View>
      <View style={styles.bar}>
        {TABS.map((t) => (
          <Chip key={t} label={t} on={t === tab} onPress={() => setTab(t)} />
        ))}
      </View>
      <NotificationHealthScreen
        key={`${data}-${tab}`}
        diagnosis={diagnosis}
        appName="Chat"
        showHeader={false}
        look={data.startsWith('ios') ? 'ios' : 'android'}
        devMode
      />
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
    paddingTop: 8,
  },
});
