/**
 * Expo config plugin for react-native-push-doctor.
 *
 * Default (no props): changes NOTHING in the manifest except removing stale
 * push-doctor meta-data. Every Play-policy-restricted capability is OFF until
 * a flag turns it on, and each one prints a build-time warning.
 *
 *   ["react-native-push-doctor", {
 *     "batteryExemptionRequest": false,   // REQUEST_IGNORE_BATTERY_OPTIMIZATIONS (Play: restricted)
 *     "fullScreenIntent": false,          // USE_FULL_SCREEN_INTENT (Play: calls/alarms only)
 *     "exactAlarm": false,                // "schedule" | "use" (USE_EXACT_ALARM: alarm/calendar apps only)
 *     "fcmPriorityReceiver": false,       // passive c2dm receiver recording FCM priority downgrades
 *     "bootReceiver": false               // BOOT_COMPLETED receiver for the autostart heuristic
 *   }]
 */
import type { ConfigPlugin } from '@expo/config-plugins';
import type { ExpoConfig } from '@expo/config-types';
import { applyAndroidManifest, type PushDoctorPluginProps } from './android';
import { loadConfigPlugins } from './load';

export type { PushDoctorPluginProps } from './android';

const pkg = require('../../package.json') as { name: string; version: string };

const withPushDoctor: ConfigPlugin<PushDoctorPluginProps | void> = (
  config: ExpoConfig,
  props
) => {
  const { withAndroidManifest, WarningAggregator } = loadConfigPlugins();
  const p: PushDoctorPluginProps = props ?? {};
  return withAndroidManifest(config, (cfg) => {
    const warnings = applyAndroidManifest(cfg.modResults, p);
    for (const w of warnings) {
      WarningAggregator.addWarningAndroid(
        `react-native-push-doctor.${w.flag}`,
        w.text,
        w.link
      );
    }
    return cfg;
  });
};

export default loadConfigPlugins().createRunOncePlugin(
  withPushDoctor,
  pkg.name,
  pkg.version
);
