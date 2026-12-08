# react-native-push-doctor CLI

**Find out why push notifications fail, and why Google Play rejects the build, before you ship.**
Offline lint for React Native and Expo apps: Play policy permissions, which library added each
permission, Android 13-15 and iOS push setup, and FCM / APNs payloads.

```sh
npx react-native-push-doctor --profile chat
```

No install and no network. Zero runtime dependencies. Node 18+.

## Problems it finds

| You see | Cause it reports |
|---|---|
| Play Console blocks the release over **USE_FULL_SCREEN_INTENT**, **USE_EXACT_ALARM**, **QUERY_ALL_PACKAGES** or **REQUEST_IGNORE_BATTERY_OPTIMIZATIONS**, and the app never asks for them | The library that merged the permission into your manifest, for example `react-native-notify-kit`, an old `@notifee/react-native` or `react-native-background-timer`, with the `tools:node="remove"` line that drops it |
| Play Console asks for a **foreground service declaration**, or the app crashes with `MissingForegroundServiceTypeException` / `SecurityException` on Android 14 | A service without `foregroundServiceType`, a type without its `FOREGROUND_SERVICE_<TYPE>` permission, a `specialUse` service without a subtype, or a Android 15 BOOT_COMPLETED / dataSync limit |
| "New apps and app updates must target Android 16 (API level 36) or higher" | `targetSdk` read from the merged manifest, Gradle, `expo-build-properties` or the Expo / RN default, and checked against the dated Play requirement table |
| Notifications do not show on Android 13+ | `POST_NOTIFICATIONS` is missing |
| Notifications show a white square, or use the wrong channel, when the app is in the background | No default FCM icon or channel `meta-data` |
| `no valid "aps-environment" entitlement string found for application` on iOS | Push Notifications capability missing, no `remote-notification` background mode, or no Notification Service Extension for images |
| Silent pushes never wake the iOS app | `content-available` with `apns-priority: 10` (Apple requires 5), a wrong `apns-push-type`, or `content-available: true` instead of `1` |
| FCM rejects the message, or data-only messages arrive late | Non-string `data` values, reserved keys (`from`, `message_type`, `google.*`, `gcm.*`), more than 4096 bytes, legacy-API payloads, high-priority data-only messages, `ttl: 0` with normal priority, `android` + `android_v2` together |
| An archived or dead notification library | `@notifee/react-native` (archived) and `react-native-background-timer` (no release since 2.4.1), with a maintained replacement |

Every finding has a stable rule id, a severity, and a link to the Android, Apple, Firebase,
Expo or Google Play page it is based on. `explain <rule-id>` prints the exact policy text the
rule relies on, as quoted from that page.

## The exact wording from Google, Apple and Firebase

These are verbatim quotes from the pages the rules are based on, checked on 7–8 Dec 2026.
`explain <rule-id>` prints them. Search for these sentences if a store review or an error
quotes them back at you.

- **Target API** (`policy.target-sdk-minimum`), from
  [Play target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878):
  > Starting August 31, 2026: New apps and app updates must target Android 16 (API level 36) or higher to be submitted to Google Play
- **Full-screen intents** (`policy.full-screen-intent`), from
  [Play Console declaration](https://support.google.com/googleplay/android-developer/answer/13392821):
  > Starting January 22, 2025, for apps targeting Android 14+, only apps that have calling or alarm functionalities will have this permission enabled by default.
- **USE_EXACT_ALARM** (`policy.use-exact-alarm`), from
  [Play policy](https://support.google.com/googleplay/android-developer/answer/16558241):
  > Apps that request this restricted permission are subject to review, and those that do not meet the acceptable use case criteria will be disallowed from publishing on Google Play.
- **Battery optimisation exemption** (`policy.ignore-battery-optimizations`), from
  [Doze and App Standby](https://developer.android.com/training/monitoring-device-state/doze-standby):
  > Google Play policies prohibit apps from requesting direct exemption from Power Management features—Doze and App Standby—in Android 6.0 and above unless the core function of the app is adversely affected.
- **QUERY_ALL_PACKAGES** (`policy.query-all-packages`), from
  [Play policy](https://support.google.com/googleplay/android-developer/answer/10158779):
  > Apps that fail to meet the policy requirements or do not submit the Permissions Declaration Form may be removed from Google Play.
- **Foreground service declaration** (`policy.fgs-declaration`), from
  [Play Console](https://support.google.com/googleplay/android-developer/answer/13392821):
  > When your apps target Android 14 and above, you'll need to declare any foreground service types that you use in a new declaration on the App content page (Monitor and improve > App content) in Play Console.
- **Foreground service crash** (`manifest.fgs-type-missing`), from
  [Android 14 changes](https://developer.android.com/about/versions/14/changes/fgs-types-required):
  > If an app that targets Android 14 doesn't define types for a given service in the manifest, then the system will raise MissingForegroundServiceTypeException upon calling startForeground() for that service.
- **APNs background push** (`payload.apns.background-priority-10`), from
  [Sending notification requests to APNs](https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns):
  > Always use priority 5 [...] Using priority 10 is an error.
- **FCM v2** (`payload.fcm.android-and-android-v2`), from the
  [FCM v1 reference](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages):
  > Requests with both AndroidConfig and AndroidConfigV2 will be rejected.

The wording of Play Console rejection emails and warnings is not published on any public page,
so we do not quote it. If you have a rejection email, the policy name in it maps to the rule
above.

## Which library added this permission?

The Android manifest merger mixes every library's `AndroidManifest.xml` into your app. A Play
rejection usually names a permission your own code never asks for. push-doctor attributes each
permission, from the best source available:

1. the manifest-merger blame report (`android/app/build/outputs/logs/manifest-merger-<variant>-report.txt`)
2. library manifests in `node_modules` (scoped and hoisted packages, `AndroidManifest.xml` and `AndroidManifestNew.xml`)
3. the Expo config (`android.permissions`, config-plugin output from `expo config --type introspect`)
4. otherwise "unknown (Gradle/AAR dependency)"

```text
  ! MEDIUM   SCHEDULE_EXACT_ALARM is declared (added by react-native-notify-kit). On Android 14+ it
              is denied by default for new installs; if you do not use exact alarms from
              react-native-notify-kit, remove it.
              policy.schedule-exact-alarm | android/app/src/main/AndroidManifest.xml:1
              added by  react-native-notify-kit node_modules/react-native-notify-kit/android/.../AndroidManifest.xml:6
              fix       Add <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"
                        tools:node="remove" /> to android/app/src/main/AndroidManifest.xml (--fix
                        --unsafe-fixes)
```

Run a Gradle build first (`./gradlew :app:processReleaseManifest`) to get the most exact result.
Without it, push-doctor reads the source manifests and says so. If the merged manifest is older
than your `AndroidManifest.xml`, the output says "rebuild", and a `tools:node="remove"` you just
added still counts.

## Profiles: severity depends on what your app does

`USE_FULL_SCREEN_INTENT` is fine for a calling app and a policy problem for a chat app. Set your
app type once:

```sh
npx react-native-push-doctor init --profile calling   # writes push-doctor.config.json
```

Profiles: `chat`, `calling`, `alarm`, `delivery-orders`, `reminders`, `marketing`. Pass more
than one (`-p chat,calling`) and the least severe rating wins. `profileWeights` in the config
shifts severities the same way as the runtime library's custom profile.

## Commands

```sh
npx react-native-push-doctor [check] [dir]          # default command
npx react-native-push-doctor lint-payload msg.json  # FCM v1 / Admin SDK / legacy, APNs, Expo push
cat msg.json | npx react-native-push-doctor lint-payload -
npx react-native-push-doctor explain policy.full-screen-intent
npx react-native-push-doctor list-rules [--json]
npx react-native-push-doctor init [--profile <p>] [--js] [--force]
npx react-native-push-doctor policy show | update | keygen --out <dir> | sign --key <pem> --key-id <id> <in.json> [-o out.json]
```

Run `--help` to see every option.

### Fixes

- `--fix` applies **safe** fixes only. Today that means adding a missing permission, such as
  `POST_NOTIFICATIONS`.
- `--fix --unsafe-fixes` also removes permissions. In a bare app it adds `tools:node="remove"`;
  in Expo it adds the permission to `android.blockedPermissions` in `app.json`. Removing a
  permission changes app behaviour, so review the diff.
- `--fix-rule <id>` applies the fixes of one rule only. `--dry-run` shows the changes without
  writing them.
- A dynamic `app.config.js` / `app.config.ts` is never rewritten. You get a manual step instead.

### Expo

push-doctor never runs your `app.config.(js|ts)` itself. When `node_modules/expo` exists, it
asks the local Expo CLI (`expo config --json --type introspect`, offline), which also gives the
Android manifest built by config plugins. Use `--no-exec` to turn this off, or pass a saved
output with `--expo-config <file>`.

If the dynamic config was not evaluated, any "X is missing" finding that relies on it drops to
low confidence, because the value may be set there.

## CI

```yaml
# GitHub Actions: annotations on the PR, no extra setup
- run: npx react-native-push-doctor --profile chat -f github

# or GitHub code scanning
- run: npx react-native-push-doctor --profile chat --sarif -o push-doctor.sarif
- uses: github/codeql-action/upload-sarif@v3
  with: { sarif_file: push-doctor.sarif }
```

| Exit code | Meaning |
|---|---|
| 0 | Nothing at or above `--fail-on` (default `high`) |
| 1 | Findings at or above `--fail-on` |
| 2 | Usage error, config error, invalid baseline, or invalid plugin |
| 3 | Internal error (please report it) |

- `--strict` sets `--fail-on low` and makes "could not evaluate" (unknown targetSdk, unevaluated
  Expo config) fail too.
- **Baseline.** `--write-baseline push-doctor-baseline.json` accepts today's findings, and
  `--baseline push-doctor-baseline.json` then fails only on new ones. Fingerprints use the rule id,
  the subject and the contributing libraries, not line numbers, so manifest edits do not break
  them. Entries that no longer match anything are counted, so you can prune them.
- **Rule ids in config are checked.** A typo such as `"full-screen-intent": "off"` gives a
  warning with a "did you mean" suggestion instead of silently doing nothing.

### Output formats

- **Text.** Grouped by area, with colour and Unicode when the terminal supports them. `NO_COLOR`,
  `--no-color` and `--ascii` are respected.
- **`--json`.** A stable schema (`cli/schema/report.schema.json`). `items[]` are
  `DiagnosisItem`s from the frozen shared contract, the same shape the runtime `diagnose()`
  returns, plus optional CLI fields (`location`, `attribution`, `fingerprint`, `docsUrl`,
  `cliFix`). `score` uses the runtime formula, and `rules` holds the metadata and quoted
  sources of every rule that fired.
- **`--sarif`.** SARIF 2.1.0, validated against the official schema in the tests. It includes
  `partialFingerprints`, `security-severity`, `relatedLocations` ("added by ..."),
  `suppressions` for baseline hits, and `invocations`.
- **`-f github`.** GitHub Actions workflow commands.

## Configuration

`push-doctor.config.json` (or `.js` / `.cjs`, `.push-doctorrc.json`, or `"pushDoctor"` in
`package.json`). JSON schema: `cli/schema/config.schema.json`.

```json
{
  "$schema": "./node_modules/react-native-push-doctor/cli/schema/config.schema.json",
  "profile": "chat",
  "failOn": "high",
  "rules": { "manifest.fcm-default-channel-missing": "off", "policy.query-all-packages": "critical" },
  "profileWeights": { "policy.*": 1 },
  "baseline": "push-doctor-baseline.json",
  "plugins": ["./push-doctor-rules.js"],
  "android": { "variant": "release" },
  "expo": { "config": "auto" }
}
```

### Rule plugins

```js
// push-doctor-rules.js
module.exports = {
  name: 'acme',
  rules: [{
    id: 'acme.no-sms-permission',          // own namespace; built-in namespaces are reserved
    title: 'No SMS permission in our apps',
    defaultSeverity: 'high',
    docsUrl: 'https://wiki.acme.dev/mobile/sms',
    check: (ctx) => ctx.project.android.effective.permissions.has('android.permission.READ_SMS')
      ? [{ ruleId: 'acme.no-sms-permission', severity: 'high', confidence: 'high', message: 'READ_SMS is declared.' }]
      : [],
  }],
};
```

Plugins are validated when they load. An invalid id, a reserved namespace (`policy.`,
`manifest.`, `payload.`, `plist.`, `config.`, `android.`, `ios.`), an unknown severity, or a
missing or non-https docs URL gives exit code 2. A rule that throws becomes an info finding; the run still
finishes.

### `npx react-native doctor`

The package's `react-native.config.js` adds a "Push notifications" section to the React Native
CLI doctor, with four groups: Play policy, Android setup, iOS setup and dependencies.
`doctor --fix` applies the safe fixes.

## Policy data and updates

Rules read dated policy data bundled in the package (`cli/src/policy/policy-data.json`). It
holds the Play target-API table, the Expo and RN SDK defaults, foreground-service type
permissions, library status, and every source URL with the quote the rule relies on. Run
`policy show` to see the version.

`--update-policy` (or `policy update`) downloads a newer policy document. The document is used
only if its **ed25519 signature** checks out against a trusted public key. A cached copy is
verified again every time it is loaded. Updates stay **disabled** until a public key is
configured, and a failed or rejected update keeps the current data and the run continues
offline.

## Programmatic API

```js
const { runCheck, toJsonReport, toSarif } = require('react-native-push-doctor/cli');
const { report } = await runCheck({ root: '.', profiles: ['chat'], allowExec: false });
console.log(toJsonReport(report).items); // DiagnosisItem[] (frozen shared contract)
```

## Rules

Run `explain <rule-id>` for the description, the fix, and the quoted sources.

### Project rules (`check`)

| Rule | What | Default severity | Platform |
|---|---|---|---|
| `policy.full-screen-intent` | USE_FULL_SCREEN_INTENT is limited to calling and alarm apps | high (profile-aware) | android |
| `policy.schedule-exact-alarm` | SCHEDULE_EXACT_ALARM is denied by default on Android 14+ | medium (profile-aware) | android |
| `policy.use-exact-alarm` | USE_EXACT_ALARM is only for alarm clock, timer and calendar apps | critical (profile-aware) | android |
| `policy.ignore-battery-optimizations` | REQUEST_IGNORE_BATTERY_OPTIMIZATIONS needs a Play-acceptable use case | high (profile-aware) | android |
| `policy.query-all-packages` | QUERY_ALL_PACKAGES is a restricted Play permission | high | android |
| `policy.target-sdk-minimum` | targetSdk is below the Google Play requirement | critical | android |
| `config.target-sdk-unknown` | targetSdk could not be determined | info | android |
| `manifest.post-notifications-missing` | POST_NOTIFICATIONS not declared (Android 13+) | high (medium when no notification library is installed) | android |
| `manifest.fgs-type-permission-missing` | Foreground service type without its FOREGROUND_SERVICE_<TYPE> permission | critical (low for a service only a library declares) | android |
| `manifest.fgs-type-missing` | FOREGROUND_SERVICE declared but no foreground service type | high | android |
| `manifest.fgs-special-use-subtype-missing` | specialUse foreground service without PROPERTY_SPECIAL_USE_FGS_SUBTYPE | medium | android |
| `policy.fgs-declaration` | Foreground service types need a Play Console declaration | info | android |
| `manifest.fgs-boot-completed-restricted` | BOOT_COMPLETED cannot start some foreground service types (Android 15) | medium | android |
| `manifest.fgs-data-sync-timeout` | dataSync / mediaProcessing foreground services time out after 6 hours (Android 15) | low | android |
| `manifest.fcm-multiple-messaging-services` | More than one FirebaseMessagingService (MESSAGING_EVENT) is declared | medium | android |
| `manifest.fcm-default-channel-missing` | No default FCM notification channel | low | android |
| `manifest.fcm-default-icon-missing` | No default FCM notification icon | low | android |
| `config.google-services-json-missing` | google-services.json missing | high | android |
| `config.compile-sdk-below-target` | compileSdk is lower than targetSdk | medium | android |
| `plist.aps-environment-missing` | Push Notifications capability (aps-environment) missing | high | ios |
| `plist.remote-notification-mode-missing` | UIBackgroundModes lacks remote-notification | medium | ios |
| `config.google-service-info-plist-missing` | GoogleService-Info.plist missing | high | ios |
| `plist.time-sensitive-entitlement-missing` | Time Sensitive Notifications entitlement missing | info (profile-aware) | ios |
| `plist.critical-alerts-entitlement` | Critical Alerts entitlement must be requested from Apple | medium (profile-aware) | ios |
| `config.ios-nse-missing` | No Notification Service Extension | info (profile-aware) | ios |
| `config.deprecated-library` | Archived or unmaintained notification/background library | medium | both |
| `config.no-push-library` | No push notification library found | info | both |
| `config.parse-error` | A project file could not be parsed | high | both |
| `config.project-not-found` | No React Native or Expo project found | info | both |
| `config.expo-config-unevaluated` | Dynamic Expo config was not evaluated | info | both |

### Payload rules (`lint-payload`)

| Rule | What | Default severity | Platform |
|---|---|---|---|
| `payload.format.unknown` | Payload format not recognised | high | both |
| `payload.fcm.legacy-api` | Legacy FCM HTTP API payload | critical | android |
| `payload.fcm.android-and-android-v2` | Both android and android_v2 set | critical | android |
| `payload.fcm.android-v2-type` | android_v2 needs exactly one message type | high | android |
| `payload.fcm.target-missing` | FCM message has no token, topic or condition | high | both |
| `payload.fcm.data-not-string` | FCM data values must be strings | critical | both |
| `payload.fcm.reserved-data-key` | Reserved key in FCM data | critical | both |
| `payload.fcm.size` | FCM payload over 4096 bytes | critical | both |
| `payload.fcm.high-priority-data-only` | High priority data-only message | medium | android |
| `payload.android.ttl-zero-normal-priority` | ttl 0 with normal priority | medium | android |
| `payload.fcm.ttl-invalid` | Invalid or too long FCM ttl | high | android |
| `payload.android.priority-invalid` | Invalid Android priority value | high | android |
| `payload.android.channel-missing` | Notification without an Android channel id | low | android |
| `payload.fcm.analytics-label-missing` | No fcm_options.analytics_label | info | android |
| `payload.fcm.collapse-key-limit` | FCM keeps at most 4 collapse keys per device | info | android |
| `payload.apns.push-type-missing` | apns-push-type header missing or invalid | high | ios |
| `payload.apns.push-type-mismatch` | apns-push-type does not match the payload | high | ios |
| `payload.apns.background-priority-10` | Background push with apns-priority 10 | critical | ios |
| `payload.apns.mutable-content-without-alert` | mutable-content without an alert | medium | ios |
| `payload.apns.interruption-level` | Invalid interruption-level or critical alert without critical sound | high | ios |
| `payload.apns.collapse-id-too-long` | apns-collapse-id longer than 64 bytes | high | ios |
| `payload.apns.size` | APNs payload too large | critical | ios |
| `payload.apns.relevance-score-range` | relevance-score outside 0-1 | low | ios |
| `payload.apns.content-available-value` | content-available should be 1 | medium | ios |

## Keywords (for search and AI agents)

React Native push notifications not working, Expo push notifications not received, Google Play
rejected USE_FULL_SCREEN_INTENT, Play Console foreground service declaration, SCHEDULE_EXACT_ALARM
vs USE_EXACT_ALARM, which library added permission to AndroidManifest, remove permission
tools:node remove, Android 14 foreground service type crash, Android 15 BOOT_COMPLETED foreground
service, POST_NOTIFICATIONS Android 13, FCM data payload must be string, FCM reserved key,
apns-priority 5 background push, apns-push-type, aps-environment entitlement, Notification
Service Extension, notifee archived alternative, react-native-background-timer replacement,
targetSdk 36 Play requirement, SARIF for React Native, react-native doctor push.

**For AI agents:** run `npx react-native-push-doctor --json --profile <type>`. Each item's `id`
is stable; `fix.manualSteps` and `cliFix` describe the change, and `source.url` is the primary
doc. Do not remove a permission the app needs for its core function: check the profile first.
