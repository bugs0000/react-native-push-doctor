/**
 * Codegen spec for the PushDoctor TurboModule (New Architecture only).
 *
 * Native code is intentionally thin: it reads raw platform state and opens
 * intents/URLs. Every verdict (status, severity, confidence) is computed in
 * TypeScript (src/android/*, src/ios/*). Plain `Object` is used for
 * snapshots because it is understood by codegen from RN 0.76 onwards.
 */

import { TurboModuleRegistry, type TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  /**
   * Android: raw snapshot of every probe. Each probe value is either the
   * raw value or `{ "__unsupported": "<reason>" }` / `{ "__error": "<msg>" }`.
   * iOS: rejects with E_UNSUPPORTED_PLATFORM.
   */
  getAndroidSnapshot(options: {
    channelIds: string[];
    channelGroupIds: string[];
    exitReasonsLimit: number;
    includeFcmToken: boolean;
  }): Promise<Object>;

  /** iOS: raw UNNotificationSettings + app state snapshot. Android: rejects. */
  getIosSnapshot(): Promise<Object>;

  /** Android: values of the requested system properties (getprop). iOS: {}. */
  getSystemProperties(keys: string[]): Promise<Object>;

  /**
   * Android: try each intent in order with startActivity; catch
   * ActivityNotFoundException / SecurityException / RuntimeException and go
   * to the next. Resolves { openedIndex: number (-1 = none), attempts: [{
   * index, outcome, error? }] }. Never rejects for launch failures.
   */
  openIntents(intents: Object[]): Promise<Object>;

  /**
   * Request POST_NOTIFICATIONS (Android 13+) / iOS authorization
   * (alert, sound, badge + extra options). Resolves "granted" | "denied" |
   * "blocked" | "unavailable".
   */
  requestNotificationPermission(iosOptions: string[]): Promise<string>;

  /**
   * Play-restricted: show the ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS
   * dialog. Rejects E_DISABLED_BY_CONFIG unless the config-plugin flag
   * (meta-data com.pushdoctor.allow_battery_exemption_request) is set and
   * the permission is declared.
   */
  requestIgnoreBatteryOptimizations(): Promise<Object>;

  /**
   * iOS: open the app's notification settings
   * (UIApplicationOpenNotificationSettingsURLString on iOS 16+, else
   * UIApplicationOpenSettingsURLString). kind: "notifications" | "app".
   * Resolves { opened: boolean, url: string }.
   */
  openIosSettings(kind: string): Promise<Object>;

  /**
   * Record an FCM message's priorities into the native ring buffer (used by
   * the RNFB / Expo adapters from JS). Fields: messageId, priority,
   * originalPriority (FCM ints: 0 unknown, 1 high, 2 normal), sentTime.
   */
  recordRemoteMessage(message: Object): void;

  /** Clear the FCM priority ring buffer. */
  clearPriorityHistory(): Promise<void>;

  /** Tiny key/value cache in app-private storage (dataset refresh). */
  readCache(key: string): Promise<string | null>;
  writeCache(key: string, value: string): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('PushDoctor');
