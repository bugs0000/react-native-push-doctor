---
name: play-policy-push-permissions
description: Find and fix Google Play policy problems in a React Native or Expo app's Android manifest before release, with npx react-native-push-doctor. Use when Play Console rejects or warns about USE_FULL_SCREEN_INTENT, USE_EXACT_ALARM, SCHEDULE_EXACT_ALARM, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, QUERY_ALL_PACKAGES or a foreground service declaration; when asked which library added a permission to AndroidManifest.xml; how to remove a merged permission with tools:node="remove" or Expo blockedPermissions; MissingForegroundServiceTypeException on Android 14; targetSdk / target API level requirements; or adding push / Play-policy checks to CI with SARIF or GitHub annotations.
---

# Google Play policy lint for push-related permissions

## Run it

```sh
npx react-native-push-doctor --profile <chat|calling|alarm|delivery-orders|reminders|marketing>
```

No install needed, offline, Node 18+. Run a release build first for the most exact result
(`cd android && ./gradlew :app:processReleaseManifest`), because the merged manifest and the merger blame report
show which library added each permission.

## Read the findings

Each finding has a rule id, severity, file and line, "added by <library>", and a fix. `npx react-native-push-doctor
explain <rule-id>` prints the quoted policy text and its source URL.

| Rule | Meaning |
|---|---|
| `policy.full-screen-intent` | `USE_FULL_SCREEN_INTENT`: granted by default only to calling and alarm apps (Android 14+) |
| `policy.use-exact-alarm` | `USE_EXACT_ALARM`: alarm clock, timer and calendar apps only |
| `policy.schedule-exact-alarm` | `SCHEDULE_EXACT_ALARM`: denied by default for new installs on Android 14+ |
| `policy.ignore-battery-optimizations` | `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`: needs an acceptable use case |
| `policy.query-all-packages` | `QUERY_ALL_PACKAGES`: restricted; use targeted `<queries>` |
| `manifest.fgs-*`, `policy.fgs-declaration` | Foreground service types, permissions, Play Console declaration |
| `policy.target-sdk-minimum` | targetSdk below the dated Play requirement |

## Fix

- Decide with the developer whether the app's **core function** needs the permission (the profile helps). Do not
  remove a permission a calling or alarm feature needs.
- Safe fixes only: `npx react-native-push-doctor --fix`. Removing permissions:
  `npx react-native-push-doctor --fix --unsafe-fixes --dry-run`, review, then without `--dry-run`. In a bare app this adds
  `<uses-permission android:name="..." tools:node="remove" />`; in Expo it adds the permission to
  `android.blockedPermissions`. Dynamic `app.config.js` files are never rewritten; apply the printed manual step.

## CI

```yaml
- run: npx react-native-push-doctor --profile chat -f github
# or code scanning:
- run: npx react-native-push-doctor --profile chat --sarif -o push-doctor.sarif
- uses: github/codeql-action/upload-sarif@v3
  with: { sarif_file: push-doctor.sarif }
```

Exit codes: 0 ok, 1 findings at or above `--fail-on` (default `high`), 2 usage or config error, 3 internal error.
Accept existing findings with `--write-baseline push-doctor-baseline.json`, then `--baseline` fails only on new ones.
