/**
 * react-native-push-doctor example.
 *
 *   Health  drop-in NotificationHealthScreen (react-native-push-doctor/ui)
 *   Custom  your own screen from the UI building blocks (dark theme)
 *   Core    the headless API: useDiagnosis(), fix(), attest(), openSettings(), MIUI add-on
 *   Raw     the raw DiagnosisReport JSON
 *   Gallery every screen state from fixed data
 *
 * The profile picker on top re-ranks every live screen. A hidden automation
 * mode (src/automation.ts) runs commands from adb deep links and writes
 * PD_RESULT lines to logcat (one line per command result), so a device run
 * can be scripted and asserted from the host.
 */
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import { registerProbe } from 'react-native-push-doctor';
import { registerMiuiProbe } from 'react-native-push-doctor-miui';
import { startAutomation } from './src/automation';
import {
  PROFILE_CHOICES,
  resolveProfile,
  type ProfileChoice,
} from './src/config';
import { CoreScreen } from './src/screens/CoreScreen';
import { CustomScreen } from './src/screens/CustomScreen';
import { HealthGallery } from './src/screens/HealthGallery';
import { HealthScreen } from './src/screens/HealthScreen';
import { RawReportScreen } from './src/screens/RawReportScreen';
import { Chip, usePalette } from './src/chrome';

// Global add-on registry: useDiagnosis() and the drop-in screen pick it up.
registerMiuiProbe(registerProbe, { reportProbeFailures: true });

const TABS = ['Health', 'Custom', 'Core', 'Raw', 'Gallery'] as const;
type Tab = (typeof TABS)[number];

function Shell() {
  const [tab, setTab] = useState<Tab>('Health');
  const [choice, setChoice] = useState<ProfileChoice>('chat');
  const profile = resolveProfile(choice);
  const c = usePalette();

  useEffect(() => startAutomation(), []);

  return (
    <SafeAreaView
      style={[styles.flex, { backgroundColor: c.bg }]}
      edges={['top', 'bottom']}
    >
      {tab !== 'Gallery' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.profiles, { borderBottomColor: c.border }]}
          contentContainerStyle={styles.profilesContent}
        >
          {PROFILE_CHOICES.map((p) => (
            <Chip
              key={p}
              label={p}
              on={p === choice}
              testID={`profile-${p}`}
              onPress={() => setChoice(p)}
            />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.flex}>
        {/* key: a new profile remounts the screen so it re-diagnoses at once. */}
        {tab === 'Health' ? (
          <HealthScreen key={choice} profile={profile} />
        ) : null}
        {tab === 'Custom' ? (
          <CustomScreen key={choice} profile={profile} />
        ) : null}
        {tab === 'Core' ? <CoreScreen key={choice} profile={profile} /> : null}
        {tab === 'Raw' ? (
          <RawReportScreen key={choice} profile={profile} />
        ) : null}
        {tab === 'Gallery' ? <HealthGallery /> : null}
      </View>
      <View
        style={[
          styles.tabs,
          { borderTopColor: c.border, backgroundColor: c.surface },
        ]}
        accessibilityRole="tablist"
      >
        {TABS.map((t) => {
          const on = t === tab;
          return (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              testID={`tab-${t}`}
              style={styles.tab}
              onPress={() => setTab(t)}
            >
              <View
                style={[
                  styles.tabMark,
                  { backgroundColor: on ? c.accent : 'transparent' },
                ]}
              />
              <Text
                maxFontSizeMultiplier={1.4}
                style={[
                  styles.tabText,
                  { color: on ? c.accentText : c.textMuted },
                  on && styles.tabTextOn,
                ]}
              >
                {t}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

function Root() {
  const dark = useColorScheme() === 'dark';
  return (
    <>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <Shell />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Root />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  profiles: { flexGrow: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  profilesContent: { gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  tabs: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: { flex: 1, alignItems: 'center', minHeight: 52, paddingBottom: 10 },
  tabMark: { height: 2, width: 24, borderRadius: 1, marginBottom: 10 },
  tabText: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  tabTextOn: { fontWeight: '600' },
});
