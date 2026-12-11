# Changelog

All notable changes to `react-native-push-doctor` are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Tests

- GitHub Actions annotation formatting is covered for severity levels, escaping, locations, attribution, fix hints
  and suppressed findings (#17).
- Every `SRC` entry in `src/sources.ts` is checked for a non-empty `api`, an `https:` URL on an allowed docs
  host and a valid `kind` (#13).

## [0.1.0] - 2026-12-08

First public release.

### Added

- `diagnose(options)`: a ranked `DiagnosisReport` of every setting that can stop push notifications, with `status`
  (`problem` / `ok` / `unknown` / `not_applicable`), `severity`, `confidence` and the source API + doc URL for
  each item. Never throws for device state; unreadable values are `unknown`.
  - Android: notification permission and app switch, paused apps, channels and channel groups, battery
    (Unrestricted / Optimized / Restricted), battery saver, standby bucket, Data Saver, hibernation, process-exit
    history, exact alarms, full-screen intents, Do Not Disturb, Google Play services, FCM token, FCM priority
    downgrades, and OEM screens (autostart, background activity, app launch, sleeping apps, battery, MIUI
    optimisation off, Sony STAMINA).
  - iOS: authorization (denied, not determined, provisional), alert / sound / badge / lock screen / Notification
    Center switches, Time Sensitive, Critical Alerts, Scheduled Summary, Focus, Low Power Mode, Background App
    Refresh, APNs registration.
- Profiles `chat`, `calling`, `alarm`, `delivery-orders`, `reminders`, `marketing`, and custom weight profiles.
- `fix(item)`: permission dialogs or settings screens tried in order (maker → stock Android → App info), every
  attempt reported, re-check when the user returns (`stateChanged`).
- `openSettings(purpose)`, `attest()` / `clearAttestations()`, `getLastReport()`, `registerProbe()`.
- `useDiagnosis()` React hook with foreground refresh.
- Drop-in, themeable, translatable notification health screen and building blocks (`react-native-push-doctor/ui`).
- FCM priority-downgrade detector: `recordRemoteMessage` (React Native Firebase), `recordExpoNotification`
  (expo-notifications), Kotlin `PushDoctorFcm.record`, or the passive receiver.
- Expo config plugin: `batteryExemptionRequest`, `fullScreenIntent`, `exactAlarm`, `fcmPriorityReceiver`,
  `bootReceiver`; all off by default, with build-time Google Play policy warnings.
- Opt-in signed (ed25519) remote refresh of the OEM dataset; opt-in telemetry to the developer's own endpoint.
- CLI `npx react-native-push-doctor`: Google Play policy and push setup lint, permission attribution ("which
  library added this permission"), FCM / APNs / Expo payload lint, text / JSON / SARIF / GitHub output, baselines,
  rule plugins, safe fixes, and a "Push notifications" section in `npx react-native doctor`.
  - Attribution names the exact source: a non-main source set (`src/debug`, flavors) from the merger report, and
    our own config plugin flag (`batteryExemptionRequest`, `fullScreenIntent`, `exactAlarm` in app.json), whose
    fix is "turn the flag off" instead of editing a generated manifest.
  - `manifest.fgs-type-permission-missing` is `low` and conditional for a service that only a library declares
    (it crashes only if started); it stays `critical` for the app's own services and for expo-location with its
    foreground-service switch on.
  - `manifest.post-notifications-missing` is `medium` and conditional when no notification library is installed.
- Jest mock: `react-native-push-doctor/mock`, with every export of the main entry (parity-tested).

[Unreleased]: https://github.com/farisbasha/react-native-push-doctor/compare/react-native-push-doctor@0.1.0...HEAD
[0.1.0]: https://github.com/farisbasha/react-native-push-doctor/releases/tag/react-native-push-doctor@0.1.0
