import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import type { DiagnosisReport } from '../contract';
import { itemKey } from '../contract';
import { useHealthUI } from './context';
import { FixButton } from './FixButton';
import { T } from './primitives';

export interface DevPanelProps {
  visible: boolean;
  report: DiagnosisReport | null;
  onClose: () => void;
  onShareJson?: () => void;
  /** Pre-select an item key. */
  initialKey?: string;
  testID?: string;
}

/**
 * Raw evidence behind each verdict, for developers and support. Shown only
 * when `devMode` is on (default: __DEV__).
 */
export function DevPanel({
  visible,
  report,
  onClose,
  onShareJson,
  initialKey,
  testID = 'health-dev-panel',
}: DevPanelProps) {
  const { theme, strings, reduceMotion } = useHealthUI();
  const c = theme.colors;
  const items = report?.items ?? [];
  const [sel, setSel] = useState<string>(initialKey ?? 'report');
  const current = items.find((i) => itemKey(i) === sel);

  const kv = (k: string, v: string) => (
    <View key={k} style={{ flexDirection: 'row', gap: 14, paddingVertical: 3 }}>
      <T variant="caption" color={c.textMuted} style={{ width: 104 }}>
        {k}
      </T>
      <T variant="caption" weight="500" style={{ flex: 1 }} selectable>
        {v}
      </T>
    </View>
  );

  const json = current
    ? JSON.stringify(
        {
          id: current.id,
          subject: current.subject,
          status: current.status,
          evidence: current.evidence,
          attested: current.attested,
          fix: current.fix,
        },
        null,
        2
      )
    : JSON.stringify(
        report ? { ...report, items: `${items.length} items` } : null,
        null,
        2
      );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent
      testID={testID}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.dev.close}
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: c.scrim,
          }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: theme.radii.sheet,
            borderTopRightRadius: theme.radii.sheet,
            maxHeight: '90%',
          }}
        >
          <ScrollView
            contentContainerStyle={{
              padding: 20,
              paddingTop: 10,
              paddingBottom: 30,
            }}
          >
            <View
              style={{
                width: 36,
                height: 5,
                borderRadius: 3,
                backgroundColor: c.border,
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <T variant="sheetTitle" accessibilityRole="header">
              {strings.dev.title}
            </T>
            <T variant="caption" color={c.textMuted} style={{ marginTop: 6 }}>
              {strings.dev.subtitle}
            </T>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: 16, marginHorizontal: -20 }}
              contentContainerStyle={{ gap: 6, paddingHorizontal: 20 }}
            >
              {['report', ...items.map(itemKey)].map((k) => {
                const on = k === sel;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setSel(k)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    hitSlop={{ top: 5, bottom: 5 }}
                    style={{
                      paddingVertical: 7,
                      paddingHorizontal: 12,
                      borderRadius: 999,
                      backgroundColor: on ? c.text : c.surfaceMuted,
                      minHeight: 34,
                      justifyContent: 'center',
                    }}
                  >
                    <T
                      variant="caption"
                      weight={on ? '600' : '400'}
                      color={on ? c.bg : c.text}
                    >
                      {k === 'report'
                        ? strings.dev.report
                        : k.replace(/^(android|ios)\./, '')}
                    </T>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ marginTop: 14 }}>
              {current
                ? [
                    kv(strings.dev.status, current.status),
                    kv(
                      strings.dev.severity,
                      `${current.severity} (${report?.profile ?? 'no'} profile)`
                    ),
                    kv(strings.dev.baseSeverity, current.baseSeverity),
                    kv(strings.dev.confidence, current.confidence),
                    kv(
                      strings.dev.source,
                      `${current.source.api}${current.source.kind ? ` (${current.source.kind})` : ''}`
                    ),
                    kv(
                      strings.dev.fixPath,
                      current.fix?.candidates?.join(' > ') ||
                        current.fix?.purpose ||
                        strings.dev.none
                    ),
                  ]
                : report
                  ? [
                      kv('Score', String(report.score)),
                      kv(
                        'Dataset',
                        `${report.datasetVersion} (${report.datasetSource})`
                      ),
                      kv(
                        'ROM',
                        `${report.device.romName} ${report.device.romVersion}`.trim()
                      ),
                      kv(
                        'Maker key',
                        report.device.makerKey ?? strings.dev.none
                      ),
                      kv('Duration', `${report.durationMs} ms`),
                    ]
                  : null}
            </View>
            <View
              style={{
                marginTop: 10,
                padding: 12,
                paddingHorizontal: 14,
                borderRadius: theme.radii.group,
                backgroundColor: c.surfaceMuted,
              }}
            >
              <T
                variant="small"
                mono
                selectable
                style={{ fontSize: 11.5, lineHeight: 17 }}
                testID="health-dev-json"
              >
                {json}
              </T>
            </View>
            {onShareJson ? (
              <FixButton
                label={strings.dev.shareJson}
                icon="share"
                variant="tonal"
                onPress={onShareJson}
                block
                style={{ marginTop: 18, minHeight: 50 }}
              />
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
