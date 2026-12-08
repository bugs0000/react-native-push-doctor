/**
 * 5. Fully custom screen from the building blocks: dark theme, brand accent,
 * only the critical + high cards, translated strings.
 *
 * The accent is a teal on purpose: a brand colour should not look like a
 * severity colour (red / orange / amber mean "problem" on this screen).
 */
import { ScrollView, StyleSheet, View } from 'react-native';
import type { CustomProfile, Profile } from 'react-native-push-doctor';
import {
  HealthSummary,
  HealthUIProvider,
  IssueCard,
  SectionHeader,
  T,
  createHealthTheme,
  useHealthScreen,
} from 'react-native-push-doctor/ui';
import { DEFAULT_CHANNELS } from '../config';

const theme = createHealthTheme({ scheme: 'dark', accent: '#4FD1C5' });

export function CustomScreen({
  profile,
}: {
  profile: Profile | CustomProfile;
}) {
  const c = useHealthScreen({
    profile,
    appName: 'Ring',
    channels: DEFAULT_CHANNELS,
  });
  const urgent =
    c.view?.items.filter((v) => v.group === 'critical' || v.group === 'high') ??
    [];
  return (
    <HealthUIProvider theme={theme} appName="Ring">
      <ScrollView
        style={{ backgroundColor: theme.colors.bg }}
        contentContainerStyle={styles.content}
      >
        <HealthSummary
          view={c.view}
          headline={c.summary.headline}
          sub={c.summary.sub}
          loading={c.loading}
          onRecheck={c.refresh}
        />
        {urgent.length ? (
          <View style={styles.section}>
            <SectionHeader
              sectionKey="critical"
              title="Needs a change now"
              count={urgent.length}
            />
            <View style={styles.cards}>
              {urgent.map((v) => (
                <IssueCard
                  key={v.key}
                  view={v}
                  fixState={c.fixStates[v.key]}
                  steps={c.stepsFor(v)}
                  onFix={c.fix}
                  onAttest={c.attest}
                  onDone={c.done}
                />
              ))}
            </View>
          </View>
        ) : null}
        {!c.loading && urgent.length === 0 ? (
          <T variant="body" color={theme.colors.textMuted} style={styles.empty}>
            Nothing critical or high on this phone for this profile.
          </T>
        ) : null}
      </ScrollView>
    </HealthUIProvider>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  section: { marginTop: 28 },
  cards: { gap: 10 },
  empty: { marginTop: 28, paddingHorizontal: 4 },
});
