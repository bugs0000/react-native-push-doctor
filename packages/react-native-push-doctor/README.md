<!-- Generated from README.md by docs/scripts/sync-readme.mjs. Edit README.md, then run: node docs/scripts/sync-readme.mjs -->

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/.github/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/.github/assets/logo-light.svg" alt="react-native-push-doctor logo: a notification bell inside a segmented health ring" width="112">
</picture>

# react-native-push-doctor

**Find out why push notifications don't arrive on a user's phone, then fix it in one tap.**<br>
Android OEM battery killers (Xiaomi / HyperOS, Samsung, OPPO, vivo, Huawei, Honor, OnePlus, realme), blocked channels,
FCM priority downgrades and iOS settings, plus a Google Play policy lint for CI.

[![npm version](https://img.shields.io/npm/v/react-native-push-doctor?style=flat-square&color=3049D1)](https://www.npmjs.com/package/react-native-push-doctor)
[![npm downloads](https://img.shields.io/npm/dm/react-native-push-doctor?style=flat-square)](https://www.npmjs.com/package/react-native-push-doctor)
[![license MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](https://github.com/farisbasha/react-native-push-doctor/blob/main/LICENSE)
[![CI](https://img.shields.io/github/actions/workflow/status/farisbasha/react-native-push-doctor/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/farisbasha/react-native-push-doctor/actions/workflows/ci.yml)
[![New Architecture](https://img.shields.io/badge/New%20Architecture-TurboModule-6E56CF?style=flat-square)](https://reactnative.dev/architecture/landing-page)
[![Expo](https://img.shields.io/badge/Expo-config%20plugin-000020?style=flat-square&logo=expo)](#expo)
[![platforms](https://img.shields.io/badge/platforms-Android%20%7C%20iOS-3ddc84?style=flat-square)](#what-it-checks)

<img src="https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/design/overview-rn.png" alt="The notification health screen three times: Android in light theme listing problems ranked by impact, iOS in dark theme with Time Sensitive and Scheduled Summary problems, and a real screenshot from a Samsung Galaxy A22 on Android 13 showing three settings to fix" width="100%">

</div>

You send a push from FCM or APNs and the server says `success`, but the phone shows nothing. On Android the
usual cause is a setting the user never knowingly changed: the maker's autostart switch, a "Restricted" battery
mode, a muted channel, a "sleeping apps" list. On iOS it is Focus, Scheduled Summary or a provisional
authorization. `react-native-push-doctor` reads every one of these settings **on the device**, ranks them by how
likely they are to drop **your** kind of push (chat, calling, alarm, delivery, reminders, marketing), and opens
the exact settings screen to fix each one, with fallbacks when that screen does not exist on the user's ROM.

- **`diagnose()`** returns a typed, ranked report. Every item has a status, a severity, a confidence and the
  Android or Apple API it was read from. A setting that cannot be read is `unknown`, never a guessed `ok`.
- **`fix(item)`** opens the right screen (maker screen first, then stock Android, then App info), reports
  which one actually opened, and checks again when the user comes back.
- **FCM priority-downgrade detector**: tells you when FCM delivered your high-priority messages as normal
  priority, which is how chat and delivery pushes end up minutes late.
- **Drop-in "notification health" screen** (`react-native-push-doctor/ui`), themeable, translatable,
  accessible. The logic also works headless (`useDiagnosis()`).
- **Open OEM dataset**: maker screens come from [`android-oem-settings`](https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/android-oem-settings)
  (29 makers, 196 candidate screens, 390 source citations, CC BY 4.0), not from hard-coded `switch` statements.
- **Play-policy safe by default**: the library adds no restricted permission. `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`,
  `USE_FULL_SCREEN_INTENT`, `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` are each one config flag away, with a build warning.
- **CLI doctor**: `npx react-native-push-doctor` lints your project and push payloads for Google Play policy and
  push setup problems, says which library added each risky permission, and outputs text, JSON, SARIF or GitHub annotations.

**Support:** React Native 0.76+ with the New Architecture (TurboModule, bridgeless), Expo SDK 52+ (development
build or prebuild, not Expo Go), Android 7+ (API 24), iOS: React Native's minimum (15.1 on 0.76). The CLI needs Node 18+.

## Contents

- [30-second quick start](#30-second-quick-start)
- [How it compares](#how-it-compares-to-the-alternatives)
- [Problems it solves](#problems-it-solves)
- [Install](#install) ([Expo](#expo), [bare React Native](#bare-react-native))
- [Usage](#usage)
- [What it checks](#what-it-checks) · [Tested on a real device](#tested-on-a-real-device)
- [API reference](#api-reference)
- [Config plugin options](#config-plugin-options)
- [Notification health screen (UI)](#notification-health-screen-react-native-push-doctorui)
- [CLI doctor](#cli-doctor-npx-react-native-push-doctor)
- [Google Play policy](#google-play-policy)
- [What this cannot do](#what-this-cannot-do)
- [Troubleshooting](#troubleshooting) · [FAQ](#faq) · [Migration guides](#migration-guides)
- [Packages in this repo](#packages-in-this-repo) · [For AI agents](#for-ai-agents) · [Contributing](#contributing)

## 30-second quick start

```sh
npx expo install react-native-push-doctor      # Expo (then rebuild your dev client)
npm install react-native-push-doctor           # bare React Native (then: cd ios && pod install)
```

```tsx
import { NotificationHealthScreen } from 'react-native-push-doctor/ui';

export function NotificationSettings() {
  return <NotificationHealthScreen appName="Chat" profile="chat" channels={['messages']} />;
}
```

Or headless:

```ts
import { diagnose, fix } from 'react-native-push-doctor';

const report = await diagnose({ profile: 'chat', channels: ['messages'] });
const worst = report.items.find((i) => i.status === 'problem');
if (worst) {
  const result = await fix(worst); // opens the right screen, re-checks when the user returns
  console.log(result.opened?.kind, result.stateChanged); // 'oem' | 'aosp' | 'generic' ..., true | false | 'unknown'
}
```

Before you ship, in CI:

```sh
npx react-native-push-doctor --profile chat --sarif -o push-doctor.sarif
```

## How it compares to the alternatives

Compared with the battery / OEM-settings APIs React Native developers use today. Facts are from each project's
source code and issue tracker as of **7 Dec 2026** (versions in the header). "—" means the API does not offer it; "Not assessed" means we did not check it.

| | **react-native-push-doctor** 0.1 | [react-native-notify-kit](https://github.com/marcocrupi/react-native-notify-kit) 10.10.3 (Notifee successor) battery APIs | [react-native-battery-optimization-check](https://github.com/losthakkun/react-native-battery-optimization-check) | [react-native-background-guardian](https://github.com/ivangonzalezg/react-native-background-guardian) 1.3.1 | [AutoStarter](https://github.com/judemanutd/AutoStarter) (Android, Kotlin) |
|---|---|---|---|---|---|
| Purpose | Diagnose + fix push delivery | Notification display library; battery helpers are one part | Battery optimization check | Wake locks + battery helpers | Open the autostart screen |
| Battery state model | Unrestricted / Optimized / Restricted (`isIgnoringBatteryOptimizations` + `isBackgroundRestricted`) | Boolean `isBatteryOptimizationEnabled()` (see Notifee [#1061](https://github.com/invertase/notifee/issues/1061), `isBatteryOptimizationEnabled` reports true on Android 14+ devices that allow background usage) | Boolean | Boolean | — |
| Maker screens | Data: 29 makers, ordered candidates per purpose (autostart, battery, background activity, app launch, sleeping apps…), every candidate sourced | Hard-coded brand `switch` (12 brands) | — | Hard-coded manufacturer table (12) | Hard-coded brand table (10); last commit 2021-07 |
| ROM detection (HyperOS vs MIUI, ColorOS vs realme UI, MagicOS vs EMUI…) | Yes, from system properties | Brand only | — | Manufacturer only | Brand only |
| Tells you which screen actually opened | Yes: `opened.kind` = `oem` / `aosp` / `generic`, plus every attempt | `Promise<void>` | `void` | Resolves `true` even when only the generic fallback opened | Returns `Boolean`; rethrows `SecurityException` (AutoStarter [#84](https://github.com/judemanutd/AutoStarter/issues/84), Huawei `USE_COMPONENT` guard) |
| Re-checks after the user returns | Yes (`stateChanged`) | — | — | — | — |
| Unreadable settings (autostart, sleeping apps) | `unknown` + user attestation, never a fake boolean | `getPowerManagerInfo().activity` names the first candidate even when it does not exist on the device | — | — | — |
| Channels, POST_NOTIFICATIONS, DnD, exact alarms, full-screen intent, standby bucket, Data Saver, hibernation, kill history | All in one ranked report | Primitives for channels, alarms, full-screen intent | — | Doze / power-save booleans | — |
| iOS (authorization, Time Sensitive, Focus, Scheduled Summary, Low Power, Background App Refresh) | Yes, same report shape | Not assessed | — | — | — |
| FCM high-priority downgrade detector | Yes | — | — | — | — |
| Adds `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` to your manifest | No (opt-in flag) | Not assessed | Not assessed | **Yes**, always | Not assessed |
| Play-policy lint CLI (JSON / SARIF) | Yes | — | — | — | — |
| Licence | MIT (dataset CC BY 4.0) | Apache-2.0 | MIT | MIT | MIT |

react-native-notify-kit is a full notification library (display, triggers, FCM mode). push-doctor does not
display notifications; use it **next to** notify-kit, Notifee, expo-notifications or React Native Firebase.

## Problems it solves

### React Native notifications not received on Xiaomi / Samsung / OPPO / vivo

Also: Redmi, POCO, HyperOS, MIUI, realme, OnePlus, iQOO, Huawei, Honor, Tecno, Infinix. Symptoms:
"notifications only arrive when I open the app", "FCM not received when the app is killed / closed / swiped
away", "notifications stop after a reboot".

These makers add their own background limits on top of Android's Doze: autostart switches (MIUI / HyperOS
Security app, ColorOS startup manager, vivo background power, EMUI / MagicOS app launch), Samsung
"Sleeping apps" and "Deep sleeping apps", and per-app battery savers. None of them has a public read API.
push-doctor reports them as `oem.autostart`, `oem.background-activity`, `oem.app-launch`, `oem.sleeping-apps`
and `oem.battery`, ranks them by the maker's aggressiveness, and `fix()` opens the maker's screen for that ROM
version. For a real MIUI / HyperOS autostart read, add the opt-in
[`react-native-push-doctor-miui`](https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/react-native-push-doctor-miui) probe.

### FCM high priority message downgraded to normal priority

FCM lowers high-priority messages to normal when the app does not show a notification for them
(`RemoteMessage.getOriginalPriority() != getPriority()`). Normal-priority messages wait for Doze maintenance
windows. Record each message and `diagnose()` reports `fcm.priority.downgraded` with the ratio:

```ts
import messaging from '@react-native-firebase/messaging';
import { recordRemoteMessage } from 'react-native-push-doctor';

messaging().onMessage(recordRemoteMessage);
messaging().setBackgroundMessageHandler(async (m) => { recordRemoteMessage(m); });
```

### "isIgnoringBatteryOptimizations returns false" / battery optimization: Unrestricted vs Optimized vs Restricted

Android 12+ has three per-app battery modes. `isIgnoringBatteryOptimizations()` is `true` only for
**Unrestricted**, so a boolean cannot tell "Optimized" (usually fine) from "Restricted" (jobs and alarms do not
run, foreground services cannot start). push-doctor reports `android.battery.restricted` and
`android.battery.optimized` separately and opens the per-app battery page (`VIEW_ADVANCED_POWER_USAGE_DETAIL`),
not the global list.

### Android 13 POST_NOTIFICATIONS permission denied / notifications blocked

`android.notifications.permission-denied` (runtime permission), `android.notifications.blocked` (app switch),
`android.notifications.paused` (Digital Wellbeing "Pause app"). `fix()` shows the permission dialog when Android
still allows it, otherwise opens the app's notification settings.

### Notification channel blocked / importance NONE / channel does not exist

Pass your channel ids: `diagnose({ channels: ['messages', { id: 'calls', role: 'alerts' }] })`. You get
`android.channel.missing`, `android.channel.blocked`, `android.channel.low-importance` (an "alerts" channel
below `IMPORTANCE_HIGH` never shows heads-up) and `android.channel-group.blocked`, each with the channel id as
`subject`, and `fix()` opens that channel's settings.

### App in the RESTRICTED / RARE standby bucket, Data Saver, "pause app activity if unused"

`android.standby.bucket` (`UsageStatsManager.getAppStandbyBucket()`), `android.data-saver.restricted`,
`android.hibernation.eligible`, `android.battery.saver-on`, and `android.process.killed`
(`ApplicationExitInfo` history: OEM kills, user force-stops and freezer kills in the last 7 days).

### iOS notifications not showing: denied, provisional, Focus, Scheduled Summary, Low Power Mode

`ios.notifications.denied`, `ios.notifications.provisional` (quiet delivery), `ios.scheduled-summary.enabled`,
`ios.focus.active`, `ios.time-sensitive.disabled`, `ios.low-power-mode.on`, `ios.background-refresh.disabled`
(silent pushes), `apns.registration.missing`, and the per-style switches (alerts, sound, badge, lock screen,
Notification Center).

### Google Play rejected USE_FULL_SCREEN_INTENT / USE_EXACT_ALARM / REQUEST_IGNORE_BATTERY_OPTIMIZATIONS

Run the CLI. It tells you **which library** merged the permission into your manifest (for example a
notification or timer library) and prints the `tools:node="remove"` line that drops it. See
[CLI doctor](#cli-doctor-npx-react-native-push-doctor).

### Exact errors this package handles

| Error or symptom | Where it comes from | What push-doctor does |
|---|---|---|
| `android.content.ActivityNotFoundException: Unable to find explicit activity class {com.miui.securitycenter/...}` | An OEM screen that does not exist on this ROM version | Catches it, records the attempt, tries the next candidate, ends at App info |
| `java.lang.SecurityException: Permission Denial: starting Intent ...` (AutoStarter #84, Huawei `USE_COMPONENT`) | A screen that resolves but is guarded | Same: caught, recorded as `security-exception`, next candidate |
| `getPowerManagerInfo().activity` is `null` (Notifee [#780](https://github.com/invertase/notifee/issues/780)) | Likely a missing `<queries>` entry on apps targeting Android 11+ (the issue does not state the Android version) | The library manifest declares `<queries>` generated from the dataset's real package names; resolving is a hint, never a gate |
| Wrong Samsung settings page (AutoStarter [#86](https://github.com/judemanutd/AutoStarter/issues/86)) | "Sleeping apps" opened instead of "Never sleeping apps" | Every dataset candidate has a `purpose` and an `opensFor`; a device run that lands on the wrong page is recorded in `verified[]` with `result: wrong-page` (the dataset ships with no records yet) |
| `MissingForegroundServiceTypeException`, `no valid "aps-environment" entitlement string found for application` | Project setup | CLI rules `manifest.fgs-type-missing`, `plist.aps-environment-missing` |

## Install

```sh
npm install react-native-push-doctor
# optional, for the drop-in screen's ring and icons:
npm install react-native-svg
```

### Expo

```sh
npx expo install react-native-push-doctor
```

```json
{ "expo": { "plugins": ["react-native-push-doctor"] } }
```

Then rebuild the development build (`npx expo prebuild` or EAS Build). In **Expo Go** the native module is not
present: `diagnose()` returns a single `device.info` item that says so, and the UI shows "Couldn't check this
phone". Plugin options are in [Config plugin options](#config-plugin-options).

### Bare React Native

Autolinking does the rest. Run `cd ios && pod install` and rebuild. The New Architecture must be on (default
since React Native 0.76). For the restricted options, see the [bare equivalents](#bare-react-native-equivalents).

## Usage

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/.github/assets/how-it-works-dark.svg">
  <img src="https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/.github/assets/how-it-works-light.svg" alt="How it works: 1. diagnose() reads every notification setting on the device. 2. Ranked issues, sorted by how likely each one drops your push. 3. fix(item) opens the exact settings screen, with fallbacks. 4. Check again: reads the setting again when the user returns." width="640">
</picture>
</p>

### Diagnose and fix

```ts
import { diagnose, fix, attest } from 'react-native-push-doctor';

const report = await diagnose({
  profile: 'delivery-orders',
  channels: ['orders', { id: 'promotions', role: 'default' }],
});

report.score;            // 0..100 (100 = nothing found)
report.device.romName;   // "HyperOS"
report.counts;           // { problem: 3, unknown: 2, ok: 14, not_applicable: 6 }

for (const item of report.items) {
  // items are sorted: problems first, then severity, then confidence
  console.log(item.id, item.status, item.severity, item.confidence, item.source.api);
}

const autostart = report.items.find((i) => i.id === 'oem.autostart');
if (autostart) {
  await fix(autostart);          // opens the autostart screen for this ROM
  await attest(autostart, true); // the user says "I turned it on" (status stays 'unknown', no score penalty)
}
```

### React hook

```tsx
import { useDiagnosis } from 'react-native-push-doctor';

function NotificationHealth() {
  const { report, loading, error, fix, fixing, attest, refresh } = useDiagnosis({ profile: 'chat' });
  if (loading || !report) return <Spinner />;
  return report.items
    .filter((i) => i.status === 'problem' || i.status === 'unknown')
    .map((i) => (
      <Row key={i.id + (i.subject ?? '')} title={i.title} busy={fixing === i.id} onPress={() => fix(i)} />
    ));
}
```

The hook re-runs when the app returns to the foreground (`refreshOnForeground`, default `true`).

### Drop-in screen

```tsx
import { NotificationHealthScreen } from 'react-native-push-doctor/ui';

<NotificationHealthScreen appName="Ring" profile="calling" channels={['calls']} />;
```

See [Notification health screen](#notification-health-screen-react-native-push-doctorui) for every prop.

### Add-on and custom probes

```ts
import { diagnose, registerProbe } from 'react-native-push-doctor';
import { miuiProbe } from 'react-native-push-doctor-miui';

await diagnose({ probes: [miuiProbe()] });

// Your own check, ranked and sorted like the built-in ones:
registerProbe({
  id: 'custom.server-token',
  platforms: ['android', 'ios'],
  async run() {
    const ok = await myServerHasToken();
    return [{
      id: 'custom.server-token', title: 'Server has no push token', detail: '...',
      status: ok ? 'ok' : 'problem', severity: 'high', baseSeverity: 'high', confidence: 'certain',
      source: { api: 'GET /me/push-token', url: 'https://example.com/docs', kind: 'probe' },
      evidence: {}, platform: 'android',
    }];
  },
});
```

### Expo notifications and FCM

```ts
// expo-notifications
import * as Notifications from 'expo-notifications';
import { recordExpoNotification } from 'react-native-push-doctor';
Notifications.addNotificationReceivedListener(recordExpoNotification);
```

If you own a `FirebaseMessagingService`, call `PushDoctorFcm.record(this, message)` from Kotlin
(`com.pushdoctor.PushDoctorFcm`). Otherwise set `fcmPriorityReceiver: true` in the plugin to add a passive
receiver that only records priorities.

### Testing

```ts
jest.mock('react-native-push-doctor', () => require('react-native-push-doctor/mock'));
```

## What it checks

Every item has `status` (`problem` | `ok` | `unknown` | `not_applicable`), `severity` (`critical` … `info`,
re-ranked by your profile), `confidence` (`certain` | `likely` | `heuristic`) and `source` (the API and its
documentation URL).

| Area | Item ids |
| --- | --- |
| Android permission and app switch | `android.notifications.permission-denied`, `android.notifications.blocked`, `android.notifications.paused` |
| Channels | `android.channel.missing`, `android.channel.blocked`, `android.channel.low-importance`, `android.channel-group.blocked` |
| Battery and background | `android.battery.restricted`, `android.battery.optimized`, `android.battery.saver-on`, `android.standby.bucket`, `android.hibernation.eligible`, `android.data-saver.restricted` |
| Process deaths and reboots | `android.process.killed`, `android.boot.autostart-blocked` (opt-in `bootReceiver` heuristic) |
| Special access | `android.exact-alarm.denied`, `android.fsi.denied`, `android.dnd.active` |
| Transport | `android.gms.unavailable`, `fcm.token.missing`, `fcm.priority.downgraded` |
| OEM (dataset) | `oem.autostart`, `oem.background-activity`, `oem.app-launch`, `oem.sleeping-apps`, `oem.battery`, `oem.miui.optimization-off`, `oem.sony.stamina` |
| iOS | `ios.notifications.denied`, `ios.notifications.not-determined`, `ios.notifications.provisional`, `ios.alerts.disabled`, `ios.alert-style.none`, `ios.sound.disabled`, `ios.badge.disabled`, `ios.lockscreen.disabled`, `ios.notification-center.disabled`, `ios.time-sensitive.disabled`, `ios.critical-alerts.disabled`, `ios.scheduled-summary.enabled`, `ios.background-refresh.disabled`, `ios.low-power-mode.on`, `ios.focus.active`, `apns.registration.missing` |
| Device | `device.info` |
| Add-ons | `probe.*` (e.g. `probe.miui.autostart`), `custom.*` (yours) |

Ids are stable. `RUNTIME_ITEM_IDS` exports the list.

### Profiles

A profile shifts severities for what your app does. For example `calling` raises `android.fsi.denied` by two
levels and every `oem.*` item by one; `marketing` lowers battery and OEM items. The full table is
`PROFILE_WEIGHTS`.

| Profile | Raises | Lowers |
|---|---|---|
| `chat` | FCM downgrade, low-importance channel | exact alarms |
| `calling` | full-screen intent (+2), DnD, battery, standby bucket, OEM, FCM downgrade, channel importance, iOS Time Sensitive, Focus, iOS alert style | exact alarms |
| `alarm` | exact alarms, full-screen intent (+2), DnD, battery, OEM, boot heuristic, iOS Critical Alerts (+2), Time Sensitive, Focus | FCM downgrade |
| `delivery-orders` | channel importance, battery, OEM, FCM downgrade, iOS Time Sensitive, Scheduled Summary, iOS alert style | exact alarms |
| `reminders` | iOS Scheduled Summary, Time Sensitive, boot heuristic | FCM downgrade |
| `marketing` | — | battery, standby bucket, OEM, full-screen intent, exact alarms, FCM downgrade, DnD, iOS Time Sensitive, Scheduled Summary, Focus, process kills |

Custom: `diagnose({ profile: { base: 'chat', name: 'my-app', weights: { 'oem.*': 1, 'android.dnd.active': -1 } } })`.
Shifts are in severity levels (positive raises, negative lowers) and the result stays between `critical` and `info`; exact ids beat prefixes, longer prefixes beat shorter ones.

## Tested on a real device

Every `diagnose()` and `fix()` flow below was run on a **Samsung Galaxy A22 (SM-A226B), Android 13, One UI 5.1**,
with a debug build of the example app. Each phone state was set with `adb`, then checked against the report.
The full log is in [DEVICE-RESULTS.md](https://github.com/farisbasha/react-native-push-doctor/blob/main/DEVICE-RESULTS.md).

| Area | What was run | Result |
|---|---|---|
| `diagnose()` | Fresh install, permission granted and denied, battery Restricted / Optimized / Unrestricted, standby buckets `rare` and `restricted`, hibernation, low-importance and missing channels, process-kill history, exact alarms, full-screen intent (not applicable below API 34), Data Saver | 12 of 13 pass; the Data Saver check found a bug (below), fixed and re-checked |
| `fix()` | Battery page and the system battery dialog, Samsung sleeping apps and battery screens, autostart fallback to App info, unused-app restrictions, the permission dialog (allow, deny, deny twice) and fix-all across 6 items | Pass, 10 of 10 |
| MIUI add-on on a non-Xiaomi phone | Returns `not_xiaomi`, adds no items, no hidden-API log lines | Pass |
| `android-oem-settings` screens | 32 Samsung and AOSP candidates tried with `verify-on-device.mjs`, each result reviewed by hand | 21 opened the right page |

What the run also found:

- **A bug, now fixed.** The Data Saver check returned `unknown` because `getRestrictBackgroundStatus()` needs
  `ACCESS_NETWORK_STATE`. The library now declares that normal permission, and the check was re-run on the next build.
- **Samsung's Settings back stack.** Some Samsung Settings pages open in the Settings app's own task, so BACK can
  land on an earlier Settings page instead of your app. `fix()` still resolves and re-checks when the user
  switches back.
- **Not every candidate opens.** The China-ROM and legacy Samsung paths are missing on this global ROM,
  `aosp.dnd.policy-access-detail` opens the general Do Not Disturb page, and the channel page cannot be launched
  from a shell (the in-app `fix()` opens it).

This is one phone. Other makers, other Android versions and iOS have not been run on a device yet. If you run
the example app on another phone, a [device report](https://github.com/farisbasha/react-native-push-doctor/issues/new)
is very welcome.

## API reference

All functions are exported from `react-native-push-doctor`. Types are in the same entry (and in
`react-native-push-doctor/contract` without React Native imports).

### Functions

| Function | Returns | What it does |
|---|---|---|
| `diagnose(options?)` | `Promise<DiagnosisReport>` | Runs every check. Never throws for device state: unreadable values become `unknown`. |
| `fix(itemOrId, options?)` | `Promise<FixResult>` | Runs `item.fix`: permission dialog, or settings screens in order (maker → stock Android → App info), catching `ActivityNotFoundException` / `SecurityException`. Waits for the user to return, then re-checks. Accepts an item, `"id"` or `"id#subject"`. |
| `openSettings(purpose \| purpose[], { channelId? })` | `Promise<{ opened, attempts }>` | Opens the best screen for a purpose (`autostart`, `battery`, `battery-optimization`, `battery-usage-detail`, `background-activity`, `app-launch`, `sleeping-apps`, `notifications`, `channel-notifications`, `exact-alarm`, `full-screen-intent`, `app-details`, …). iOS: `notifications` opens the app's notification settings, anything else the app's settings. |
| `useDiagnosis(options?)` | `UseDiagnosisResult` | React hook: `report`, `loading`, `error`, `refresh()`, `fix()`, `fixing`, `lastFix`, `attest()`. |
| `requestNotificationPermission({ ios? })` | `Promise<'granted' \| 'denied' \| 'blocked' \| 'unavailable'>` | Shows the notification permission dialog (Android 13+ `POST_NOTIFICATIONS`, iOS authorization) when the system still allows it. `ios` is a list of authorization options (default alert, sound, badge). |
| `attest(itemOrId, value)` | `Promise<void>` | Stores the user's answer for an item that cannot be read. Status stays `unknown`; attested-`true` items carry no score penalty. |
| `clearAttestations()` | `Promise<void>` | Forget all answers. |
| `getLastReport()` | `DiagnosisReport \| null` | The last report from this JS runtime. |
| `registerProbe(probe)` | `() => void` (unregister) | Add a probe to every `diagnose()` call. `getRegisteredProbes()` lists them. |
| `recordRemoteMessage(message)` | `boolean` | Feed a React Native Firebase `RemoteMessage` to the FCM downgrade detector (Android only; keeps the last 50). Returns `true` when it was recorded, `false` when it was ignored (iOS, native module missing, or no `priority` / `originalPriority`). |
| `recordExpoNotification(notification)` | `boolean` | Same for `expo-notifications`. |
| `clearPriorityHistory()` | `Promise<void>` | Clear the FCM priority history. |
| `configureDatasetRefresh(options \| null)` | `void` | Turn the signed remote dataset refresh on (or off with `null`). **Off by default.** |
| `refreshDataset(force?)` | `Promise<DatasetRefreshResult>` | Fetch, verify (ed25519) and cache a newer dataset. Never throws. |
| `getDataset()` / `getBundledDataset()` | `OemDataset` | The dataset in use / the one shipped in the package. |
| `configureTelemetry(options \| null)` | `void` | Opt-in anonymous fix-outcome events to **your** endpoint or callback. No default endpoint exists. |
| `flushTelemetry()` | `Promise<number>` | Send queued events now; returns how many. |
| `PROFILE_WEIGHTS`, `BASE_SEVERITY`, `rankItem`, `resolveWeights`, `weightFor`, `shiftSeverity`, `compareItems`, `scoreItems` | | The ranking model, for your own UIs and tests. |
| `RUNTIME_ITEM_IDS`, `PROFILES`, `SEVERITIES`, `STATUSES`, `CONFIDENCES`, `itemKey(item)` | | Constants and helpers. |
| `PushDoctorError` | class | `code` + `message` for programmer errors (for example, the native module missing in `fix()`). |
| `LIBRARY_VERSION` | `string` | Package version. |

### `DiagnoseOptions`

| Option | Type | Default | What it does |
|---|---|---|---|
| `profile` | `'chat' \| 'calling' \| 'alarm' \| 'delivery-orders' \| 'reminders' \| 'marketing' \| CustomProfile` | none (base severities) | Re-ranks severities for your app type |
| `channels` | `(string \| { id, role?: 'alerts' \| 'default' \| 'silent' })[]` | `[]` | Channels to audit (Android 8+). `alerts` channels must be `IMPORTANCE_HIGH` or more |
| `include` / `exclude` | `string[]` | all | Item ids, exact or `'prefix.*'` (e.g. `'oem.*'`) |
| `usesExactAlarms` | `boolean` | auto: `true` when `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` is declared | Turns `android.exact-alarm.denied` on or off |
| `usesFullScreenIntent` | `boolean` | auto: `true` when `USE_FULL_SCREEN_INTENT` is declared | Turns `android.fsi.denied` on or off |
| `usesSilentPush` | `boolean` | `false` | iOS: Background App Refresh and Low Power Mode matter for `content-available` pushes |
| `checkFcmToken` | `boolean` | `true` | Read the FCM token when Firebase Messaging is linked |
| `timeoutMs` | `number` | `3000` | Per-probe timeout; a timed-out probe gives `unknown` |
| `probes` | `DiagnosisProbe[]` | `[]` | Add-on probes for this call (plus the registered ones) |
| `dataset` | `OemDataset` | bundled or refreshed | Use your own dataset |
| `includeHealthy` | `boolean` | `true` | Include `ok` and `not_applicable` items |

`useDiagnosis(options)` takes the same options plus `auto` (run on mount, default `true`) and
`refreshOnForeground` (default `true`).

### `FixOptions`

| Option | Default | What it does |
|---|---|---|
| `recheck` | `true` | Wait for the app to return to the foreground, then re-check the item |
| `recheckTimeoutMs` | `120000` | Stop waiting after this long (`stateChanged` becomes `'unknown'`) |
| `channelId` | the item's `subject` | Channel for channel fixes |
| `iosPermissionOptions` | alert, sound, badge | iOS: authorization options for a `request-permission` fix (`alert`, `sound`, `badge`, `carPlay`, `provisional`, `criticalAlert`, `providesAppNotificationSettings`) |

### Result types (short)

```ts
interface DiagnosisReport {
  schemaVersion: 1;
  items: DiagnosisItem[];          // problems first, then severity, confidence, id
  score: number;                   // 0..100
  profile: string | null;
  device: { platform; manufacturer; brand; model; rom; romName; romVersion; sdkInt; osVersion; region?;
            makerKey; makerName; aggressiveness };
  datasetVersion: string; datasetSource: 'bundled' | 'remote' | 'custom';
  generatedAt: string; libraryVersion: string; durationMs: number;
  counts: Record<'ok' | 'problem' | 'unknown' | 'not_applicable', number>;
}

interface DiagnosisItem {
  id: string; subject?: string; title: string; detail: string;
  severity: Severity; baseSeverity: Severity; status: Status; confidence: Confidence;
  source: { api: string; url: string; kind?: 'api' | 'heuristic' | 'userAttested' | 'probe' | 'dataset' };
  evidence: Record<string, unknown>;          // raw values: sdkInt, importance, bucket...
  platform: 'android' | 'ios';
  category?: 'notifications' | 'power' | 'oem' | 'transport' | 'special-access' | 'device';
  fix?: { kind: 'open-settings' | 'request-permission' | 'request-restricted' | 'manual'; purpose?; label: string;
          candidates?: string[]; permission?; channelId?; requires?; manualSteps?: string[]; url?;
          available?: boolean; unavailableReason?: 'restricted-flag-off' | 'no-screen' | 'platform' | 'native-unavailable' };
  attested?: { value: boolean; at: string };
}

interface FixResult {
  itemId: string; subject?: string;
  opened: { candidateId: string; kind: 'oem' | 'aosp' | 'generic' | 'permission-dialog' | 'ios-settings'; purpose? } | null;
  attempts: { candidateId: string; outcome: 'opened' | 'not-found' | 'security-exception' | 'error' | 'skipped'; error? }[];
  stateChanged: boolean | 'unknown';
  before: DiagnosisItem; after?: DiagnosisItem; durationMs: number;
}
```

The full, frozen contract with comments is
[`packages/react-native-push-doctor/src/contract.ts`](https://github.com/farisbasha/react-native-push-doctor/blob/main/packages/react-native-push-doctor/src/contract.ts)
(change log: [CONTRACT.md](https://github.com/farisbasha/react-native-push-doctor/blob/main/CONTRACT.md)).

### Signed dataset refresh (opt-in)

```ts
import { configureDatasetRefresh, refreshDataset } from 'react-native-push-doctor';

configureDatasetRefresh({ url: 'https://your-cdn.example/android-oem-settings.signed.json' });
const r = await refreshDataset(); // 'updated' | 'not-modified' | 'rejected-signature' | ...
```

| Option | Default | What it does |
|---|---|---|
| `url` | none (refresh is off) | HTTPS URL of a signed dataset |
| `publicKeys` | the package's bundled key | `{ keyId: base64 raw ed25519 key }` to trust |
| `minIntervalMs` | 24 h | Minimum time between network checks |
| `timeoutMs` | `8000` | Fetch timeout |
| `maxBytes` | 1 MiB | Larger responses are rejected |

A refresh is accepted only when the signature verifies, the schema validates, the `schemaVersion` matches, the
`datasetVersion` is strictly newer and it has not expired. A cached copy is verified again on every load.

### Telemetry (opt-in, off by default)

```ts
configureTelemetry({ endpoint: 'https://your-api.example/push-doctor', headers: { Authorization: '...' } });
// or: configureTelemetry({ onEvent: (e) => analytics.track('push_doctor_fix', e) });
```

Events contain only `{ type, intentId, purpose, makerKey, rom, romVersion, sdk, outcome, datasetVersion,
libraryVersion }`. No device ids, no user ids. There is no default endpoint.

## Config plugin options

```json
{
  "expo": {
    "plugins": [
      ["react-native-push-doctor", { "fcmPriorityReceiver": true, "exactAlarm": "schedule" }]
    ]
  }
}
```

| Option | Default | Adds | Google Play |
| --- | --- | --- | --- |
| `batteryExemptionRequest` | `false` | `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`; lets `fix()` show the system "ignore battery optimizations" dialog | Restricted ([acceptable uses](https://developer.android.com/training/monitoring-device-state/doze-standby#exemption-cases)) |
| `fullScreenIntent` | `false` | `USE_FULL_SCREEN_INTENT` | Granted by default only to calling and alarm apps (Android 14+) |
| `exactAlarm` | `false` | `"schedule"` → `SCHEDULE_EXACT_ALARM`; `"use"` → `USE_EXACT_ALARM` | `USE_EXACT_ALARM`: alarm clock and calendar apps only |
| `fcmPriorityReceiver` | `false` | A passive `com.google.android.c2dm.intent.RECEIVE` receiver that records priorities | none |
| `bootReceiver` | `false` | `RECEIVE_BOOT_COMPLETED` + a receiver for the "not started after reboot" heuristic | none |

With every option off, the plugin adds **no permission**. When a restricted option is off, `fix()` opens the
matching settings list instead, and the item's `fix.unavailableReason` is `restricted-flag-off`. Each
restricted option that is on (`batteryExemptionRequest`, `fullScreenIntent`, `exactAlarm`) prints a build-time warning with the policy link.

### Bare React Native equivalents

Add the permission and the matching `meta-data` to `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />
<application>
  <meta-data android:name="com.pushdoctor.allow_battery_exemption_request" android:value="true" />
  <!-- USE_FULL_SCREEN_INTENT  + com.pushdoctor.allow_full_screen_intent -->
  <!-- SCHEDULE_EXACT_ALARM or USE_EXACT_ALARM + com.pushdoctor.allow_exact_alarm -->

  <!-- fcmPriorityReceiver -->
  <receiver android:name="com.pushdoctor.PushDoctorFcmReceiver" android:exported="true"
            android:permission="com.google.android.c2dm.permission.SEND">
    <intent-filter><action android:name="com.google.android.c2dm.intent.RECEIVE" /></intent-filter>
  </receiver>

  <!-- bootReceiver (also add RECEIVE_BOOT_COMPLETED) -->
  <receiver android:name="com.pushdoctor.PushDoctorBootReceiver" android:exported="false">
    <intent-filter><action android:name="android.intent.action.BOOT_COMPLETED" /></intent-filter>
  </receiver>
</application>
```

## Notification health screen (`react-native-push-doctor/ui`)

A drop-in screen that tells your users, in plain words, why notifications from your app are not arriving and
fixes it in one tap. It runs the same `diagnose()`, groups what it finds by how badly it hurts delivery, opens
the exact settings screen for that phone maker, and checks again when the user comes back.

| Problems found (Android) | Fixing (Android, dark) | Guided steps (iOS, dark) | All good (iOS) | Developer view |
|---|---|---|---|---|
| ![Problems found: a switched-off channel and a Restricted battery setting, each with a fix button](https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/design/screens/android-light-problems.png) | ![Fixing: the channel problem marked fixed, four left](https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/design/screens/android-dark-fixing.png) | ![Guided steps: three illustrated steps to turn off Scheduled Summary](https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/design/screens/ios-dark-steps.png) | ![All good: eight of eight checks passed](https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/design/screens/ios-light-good.png) | ![Developer view: score, dataset, ROM and the raw JSON report](https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/design/screens/android-dark-dev.png) |

These five are the shipped components from `src/ui`, rendered through react-native-web from sample reports, so
the device names in them are sample data. The right-hand screen at the top of this page is a real screenshot
of the example app on a Samsung Galaxy A22 (full captures: [top](https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/design/a22/health-dark-1.png), [scrolled](https://raw.githubusercontent.com/farisbasha/react-native-push-doctor/main/design/a22/health-dark-2.png)).

No navigation, animation or SVG library is required:

| Optional package | With it | Without it |
|---|---|---|
| `react-native-svg` | Segmented score ring, vector icons and severity glyphs | Segment bar and text glyphs (same meaning, still accessible) |
| `react-native-safe-area-context` | Uses its `SafeAreaView` | Pass `insets`, or the screen pads the Android status bar |

**What the user sees**

- **A verdict, not a number**: "Messages may not arrive", "Some messages may arrive late", "Everything checks out".
  The noun follows your profile (messages, calls, alarms, order updates, reminders).
- **Problems grouped by impact**: "Blocks notifications", "Often drops notifications", "Can delay notifications",
  "Only you can check these", "Small things". Each group has its own shape as well as a colour.
- **One-tap fixes** with a live re-check: "Checking again", then "Fixed", "Not changed yet" (with steps), or
  "Did you change it?" for settings apps cannot read.
- **Never a fake "all good"**: if nothing could be checked (Expo Go, web, module not linked) it says
  "Couldn't check this phone".
- **Guided steps per phone maker** from the sourced `android-oem-settings` guidance (29 makers, CC BY 4.0), with
  "More help" links to the maker's dontkillmyapp.com page.
- **Share report**: a readable summary plus full JSON through the share sheet, for support tickets.
- **Developer view** (on in `__DEV__`): raw evidence, source API, fix path, and severity before and after the profile.

**Props** (every part has a default and an override)

| Prop | Default | What it does |
|---|---|---|
| `appName` | `'this app'` | Used in copy: "Battery setting stops **Chat** in the background" |
| `profile`, `channels`, `include`, `exclude`, `probes`, … | | Passed to `diagnose()` (all `DiagnoseOptions`) |
| `diagnosis` | built-in `useDiagnosis()` | Bring your own data source (tests, custom runner) |
| `report` | | Read-only mode: show a report (e.g. one uploaded to support) |
| `controller` | | Full control: pass your own `useHealthScreen()` result |
| `colorScheme` | `'auto'` | `'light'`, `'dark'` or follow the system |
| `look` | running platform | `'android'` (Material) or `'ios'` |
| `accent` | `#3049D1` / `#8EA1FF` | One brand colour; tints and readable text colours are derived |
| `themeOverrides` / `theme` | | Deep-partial token overrides, or a full theme (or `(scheme) => theme`) |
| `strings` | English | Deep-partial copy overrides or a full language pack |
| `stepTemplates` / `stepsFor` | dataset + built-in | Add or translate steps (`'<maker>:<purpose>'` keys beat the dataset), or replace steps per item |
| `showStepLinks`, `onOpenLink` | `true`, `Linking.openURL` | "More help" links; open them in your own in-app browser |
| `rtl` | `I18nManager.isRTL` | Force direction; layout and directional icons mirror |
| `reduceMotion` | system setting | Force motion on or off |
| `useSvg` | `true` if installed | Turn the SVG ring and icons off |
| `showHeader`, `title`, `onBack`, `headerRight` | header on | Turn the built-in header off inside a navigator |
| `summaryValue` | `'count'` | Ring centre: things to fix, or `'score'` |
| `showProfile`, `showSource`, `showFooter`, `showPrivacyNote` | `true` | Hide parts |
| `showNotApplicable` | `false` | Show checks that don't apply to this app |
| `collapsedSections` | `['ok', 'info', 'notApplicable']` | "Passed" opens by itself when nothing needs fixing |
| `devMode` | `__DEV__` | Developer view button and panel |
| `pullToRefresh` | `true` | Pull to check again |
| `insets`, `safeAreaEdges` | auto | Safe areas without forcing a dependency |
| `hideItem`, `sortItems`, `sectionOrder` | | Filter and order items and sections |
| `fixedHoldMs` | `2600` | How long "Fixed" stays on the card before it moves to Passed |
| `onFixResult`, `onFixError`, `onAttest`, `onShareReport` | | Analytics hooks and a custom share action |

**Slots**: `renderHeader`, `renderSummary`, `renderSectionHeader`, `renderIssueCard`, `renderMinorRow`,
`renderPassedRow`, `renderFooter`, `renderLoading`, `renderError`, `renderEmpty`, plus
`ListHeaderComponent` / `ListFooterComponent`. Each `render*` receives the default element so you can wrap it.

```tsx
<NotificationHealthScreen
  appName="Chat"
  renderIssueCard={(view, props, defaults) =>
    view.item.id === 'oem.autostart' ? <MyAutostartExplainer {...props} /> : defaults
  }
/>
```

**Theming**

```tsx
import { createHealthTheme, NotificationHealthScreen } from 'react-native-push-doctor/ui';

const theme = (scheme: 'light' | 'dark') =>
  createHealthTheme({ scheme, accent: '#E5484D', overrides: { radii: { card: 12 }, shadow: false } });

<NotificationHealthScreen theme={theme} />;
```

Tokens: `colors` (surfaces, text, accent, a strong and a soft colour per severity), `radii`, `spacing`,
`typography` (system fonts, a `maxFontSizeMultiplier` cap for Dynamic Type), `ring`, `shadow`. Default text
colours pass WCAG AA on their surfaces (unit tested), and `accent` derives button-text and link colours that
also pass.

**Translations**

```tsx
import { NotificationHealthScreen, type HealthStrings, type DeepPartial } from 'react-native-push-doctor/ui';

const de: DeepPartial<HealthStrings> = {
  locale: 'de',
  title: 'Benachrichtigungen',
  headline: { blocking: '{noun} kommen eventuell nicht an' },
  profileNoun: { chat: 'Nachrichten' },
  items: { 'android.battery.restricted': { title: 'Akku-Einstellung stoppt {app} im Hintergrund' } },
};

<NotificationHealthScreen strings={de} />;
```

Every check id has English copy in `EN_ITEMS`. Unknown ids (your `custom.*` probes) fall back to the item's own
`title` / `detail`.

**Build your own screen**: all logic is in `useHealthScreen()`. The blocks are exported: `HealthSummary`,
`ScoreRing`, `IssueCard`, `FixButton`, `GuidedSteps`, `GuidedStepsSheet`, `SectionHeader`, `ListRow`,
`Collapsible`, `DevPanel`, `StepIllustration`, `Icon`, `SevGlyph`, inside `HealthUIProvider`.

**Accessibility**: every control has a role and a label; severity is never colour alone; fix progress is a
polite live region; Dynamic Type up to 1.8x; Reduce Motion respected; primary buttons are 44 pt (iOS) / 40 dp plus
hit slop (Android) high; full RTL.

**Privacy**: the screen runs on the phone only. Nothing is sent anywhere unless the user taps **Share report**.

## CLI doctor (`npx react-native-push-doctor`)

Offline lint for React Native and Expo apps, before you ship. Zero runtime dependencies, Node 18+.

```sh
npx react-native-push-doctor --profile chat            # lint the project in the current folder
npx react-native-push-doctor --sarif -o doctor.sarif   # GitHub code scanning
npx react-native-push-doctor -f github                 # GitHub Actions annotations
npx react-native-push-doctor lint-payload message.json # FCM v1 / APNs / Expo push payload
npx react-native-push-doctor explain policy.full-screen-intent
npx react-native-push-doctor init --profile calling    # writes push-doctor.config.json
```

| You see | Cause it reports |
|---|---|
| Play Console blocks the release over **USE_FULL_SCREEN_INTENT**, **USE_EXACT_ALARM**, **QUERY_ALL_PACKAGES** or **REQUEST_IGNORE_BATTERY_OPTIMIZATIONS**, and your code never asks for them | The library that merged the permission into your manifest, with the `tools:node="remove"` line that drops it |
| Play Console asks for a **foreground service declaration**, or `MissingForegroundServiceTypeException` / `SecurityException` on Android 14 | A service without `foregroundServiceType`, a type without its `FOREGROUND_SERVICE_<TYPE>` permission, a `specialUse` service without a subtype, Android 15 `BOOT_COMPLETED` / `dataSync` limits |
| "New apps and app updates must target Android 16 (API level 36) or higher" | `targetSdk` from the merged manifest, Gradle, `expo-build-properties` or the SDK default, against the dated Play table |
| Notifications do not show on Android 13+ | `POST_NOTIFICATIONS` missing |
| White square icon, or the wrong channel, in the background | No default FCM icon or channel `meta-data` |
| `no valid "aps-environment" entitlement string found for application` | Push capability, `remote-notification` background mode or Notification Service Extension missing |
| Silent pushes never wake the iOS app | `content-available` with `apns-priority: 10` (Apple requires 5), wrong `apns-push-type`, `content-available: true` instead of `1` |
| FCM rejects the message, or data-only messages arrive late | Non-string `data` values, reserved keys, more than 4096 bytes, legacy API payloads, high-priority data-only messages, `android` + `android_v2` together |
| An archived or unmaintained library | `@notifee/react-native` (archived) and `react-native-background-timer` (no release since 2.4.1), with a maintained replacement |

Every finding has a stable rule id, a severity, the file and line, and a link to the Android, Apple, Firebase,
Expo or Google Play page it is based on; `explain <rule-id>` prints the quoted policy text. Exit codes: `0` ok,
`1` findings at or above `--fail-on` (default `high`), `2` usage or config error, `3` internal error. Baselines,
rule overrides, custom rule plugins, safe `--fix`, and a "Push notifications" section in `npx react-native doctor`
are documented in **[the CLI reference](https://github.com/farisbasha/react-native-push-doctor/blob/main/packages/react-native-push-doctor/cli/README.md)** (every option,
every rule id, JSON and SARIF formats).

## Google Play policy

The library's own Android manifest adds **no** policy-sensitive permission. Each restricted capability is opt-in:

| Capability | Permission | Who Google Play allows | How to turn it on |
|---|---|---|---|
| Direct "ignore battery optimizations" dialog | `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Apps whose core function breaks under Doze and that cannot use FCM high priority ([acceptable uses](https://developer.android.com/training/monitoring-device-state/doze-standby#exemption-cases)) | `batteryExemptionRequest: true` |
| Full-screen notifications | `USE_FULL_SCREEN_INTENT` | Granted by default (Android 14+) only to calling and alarm apps ([Play Console declaration](https://support.google.com/googleplay/android-developer/answer/13392821)) | `fullScreenIntent: true` |
| Exact alarms, user-granted | `SCHEDULE_EXACT_ALARM` | Any app, but denied by default for new installs on Android 14+ | `exactAlarm: "schedule"` |
| Exact alarms, install-time | `USE_EXACT_ALARM` | Alarm clock, timer and calendar apps only ([policy](https://support.google.com/googleplay/android-developer/answer/16558241)) | `exactAlarm: "use"` |

The one permission the library always merges is `ACCESS_NETWORK_STATE`, a normal install-time permission (no
prompt, no Play Console declaration; most apps already have it). Android enforces it on
`ConnectivityManager.getRestrictBackgroundStatus()`, which `android.data-saver.restricted` reads
([AOSP source](https://android.googlesource.com/platform/packages/modules/Connectivity/+/refs/tags/android-13.0.0_r1/service/src/com/android/server/ConnectivityService.java),
`getRestrictBackgroundStatusByCaller` → `enforceAccessPermission`). If you remove it with `tools:node="remove"`,
that item reports `unknown` and its `evidence.probe` holds the `SecurityException`.

Without the flags, `fix()` still works: it opens the matching settings **list** (for example "Battery
optimization" or "Alarms & reminders"), which any app may do without a permission.

The opt-in MIUI add-on uses non-SDK interfaces; read its
[Risks section](https://github.com/farisbasha/react-native-push-doctor/blob/main/packages/react-native-push-doctor-miui/README.md#risks-read-this) before you install it.

## What this cannot do

| Question | Answer |
|---|---|
| Read the Xiaomi / OPPO / vivo / Huawei autostart switch with a public API? | **No public API exists.** Core reports `unknown`, opens the screen and stores the user's answer (`attest`). The opt-in [`-miui`](https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/react-native-push-doctor-miui) add-on reads MIUI / HyperOS autostart through non-SDK calls and returns `unknown` when it cannot. |
| Read Samsung "Sleeping apps" / "Deep sleeping apps"? | **No.** It reports `unknown`, uses the standby bucket and kill history as hints, and opens the screen. |
| Turn a setting on by itself? | **No.** Android and iOS only let the user change these settings. `fix()` opens the screen and re-checks. |
| Prove that a push was delivered? | **Not in 0.1.** Delivery receipts are planned for 0.2. Today it diagnoses the device settings that block delivery. |
| Know that an OEM screen is the right page? | It knows which screen opened and whether the readable state changed. A dataset entry is marked `verified` only after a real device opened it. Today that covers 21 Samsung and AOSP screens on One UI 5.1 (Android 13); other makers are unverified (see [CONTRIBUTING](https://github.com/farisbasha/react-native-push-doctor/blob/main/CONTRIBUTING.md#add-a-verified-oem-record)). |
| Work in Expo Go or on the web? | **No native checks.** It says "Couldn't check this phone" instead of faking a result. |
| Work on the Old Architecture? | **No.** TurboModule only (React Native 0.76+). |
| Fix FCM priority downgrades? | **No.** It detects them. The fix is on your server: only send high priority for messages that show a notification. |
| Support HMS (Huawei Push Kit) or other non-FCM transports? | Not yet. The report shape is transport-agnostic; `android.gms.unavailable` tells you when FCM cannot work. |

## Troubleshooting

<details>
<summary><b>The report has only one item, <code>device.info</code>: "react-native-push-doctor is not linked in this build"</b></summary>

The native module is not in the build: Expo Go, the web, or the app was not rebuilt after install. Rebuild the
development build (`npx expo run:android` / `run:ios`) or the native app.
</details>

<details>
<summary><b><code>fix()</code> opens App info instead of the maker's screen</b></summary>

No dataset candidate opened on this device. Check `result.attempts`: `not-found` means the screen does not exist
on this ROM version, `security-exception` means it is guarded. Please open an
[OEM screen report](https://github.com/farisbasha/react-native-push-doctor/issues/new?template=oem-screen.yml)
with `report.device` and the attempts so the dataset can be fixed.
</details>

<details>
<summary><b><code>stateChanged</code> is <code>'unknown'</code></b></summary>

Either the setting cannot be read (OEM switches; use `attest`), or the user did not come back within
`recheckTimeoutMs` (default 2 minutes).
</details>

<details>
<summary><b><code>fcm.priority.downgraded</code> is <code>not_applicable</code> or never appears</b></summary>

Nothing was recorded yet and no receiver is declared (`not_applicable`), or nothing was recorded yet with `fcmPriorityReceiver` on, or no high-priority message has arrived yet (`unknown`). Wire
`recordRemoteMessage` (React Native Firebase) or `recordExpoNotification`, or set `fcmPriorityReceiver: true`, then
send a high-priority message.
</details>

<details>
<summary><b>The battery-optimization dialog never shows</b></summary>

`batteryExemptionRequest` is off (the Play-safe default), so `fix()` opens the list screen instead. Turn it on only
if your app qualifies under the policy.
</details>

<details>
<summary><b>TypeScript cannot find <code>react-native-push-doctor/ui</code></b></summary>

Use `"moduleResolution": "bundler"` or `"node16"` / `"nodenext"` (the React Native template default is fine).
Subpath exports need one of these.
</details>

## FAQ

**Does it send any data?** No. Nothing leaves the phone unless you turn on telemetry with your own endpoint, or the
user taps Share report in the UI.

**Does it replace Notifee / notify-kit / expo-notifications / React Native Firebase?** No. It does not display
notifications. Use it next to them.

**Is it safe for Google Play?** The default build adds no restricted permission and no non-SDK call. The restricted
options and the MIUI add-on are opt-in and documented above.

**How is the score computed?** `100 - Σ penalty`, clamped to 0..100. A `problem` costs 40 / 20 / 8 / 3 / 0 points for
`critical` / `high` / `medium` / `low` / `info` (half for `heuristic` confidence); an `unknown` item costs a quarter of that
(nothing once the user has attested it); `ok` and `not_applicable` cost nothing. See [CONTRACT.md](https://github.com/farisbasha/react-native-push-doctor/blob/main/CONTRACT.md).

**Can I show the report to support staff?** Yes: `report` is plain JSON. The UI's Share report sends a readable
summary plus the JSON, and `<NotificationHealthScreen report={uploaded} />` renders a report read-only.

**Why do most dataset entries have no `verified` record?** Because "verified" means a real device opened that
exact screen. Records are added by device runs, never from documentation. So far that is one Samsung Galaxy A22
(One UI 5.1, Android 13): 21 Samsung and AOSP screens. You can add a run for your phone: see
[CONTRIBUTING](https://github.com/farisbasha/react-native-push-doctor/blob/main/CONTRIBUTING.md#add-a-verified-oem-record).

## Migration guides

### From Notifee / react-native-notify-kit battery APIs

| Notifee / notify-kit | push-doctor |
|---|---|
| `isBatteryOptimizationEnabled()` | `diagnose({ include: ['android.battery.*'] })`: `android.battery.restricted` / `android.battery.optimized`, three states instead of a boolean |
| `openBatteryOptimizationSettings()` | `openSettings('battery-optimization')` (or `fix(item)` on the battery item) |
| `getPowerManagerInfo()` | `report.device` (`manufacturer`, `rom`, `romName`, `romVersion`, `makerKey`, `aggressiveness`) |
| `openPowerManagerSettings()` | `openSettings(['autostart', 'battery'])`; the result says which screen opened |
| `getNotificationSettings()` / `isChannelBlocked(id)` | `diagnose({ channels: [id] })`: `android.channel.*`, `android.notifications.*`, `ios.*` |
| `openAlarmPermissionSettings()` | `openSettings('exact-alarm')` |

Keep notify-kit or Notifee for displaying notifications; remove only the battery helper calls.

### From react-native-battery-optimization-check

| Before | After |
|---|---|
| `BatteryOptEnabled()` | `diagnose({ include: ['android.battery.*'] })` |
| `OpenOptimizationSettings()` | `openSettings('battery-optimization')` |
| `RequestDisableOptimization()` | `fix(item)` with `batteryExemptionRequest: true` in the plugin (only if your app qualifies) |

That package declares `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` in its manifest. After you remove it, run
`npx react-native-push-doctor` to confirm the permission is gone from your merged manifest.

### From react-native-background-guardian

| Before | After |
|---|---|
| `isIgnoringBatteryOptimizations()` | `android.battery.*` items |
| `openOEMSettings()` | `openSettings(['autostart', 'background-activity', 'battery'])` |
| `isPowerSaveMode()` | `android.battery.saver-on` |
| `requestBatteryOptimizationExemption()` | `fix(item)` with `batteryExemptionRequest: true` (opt-in) |

Wake-lock APIs have no equivalent here; keep a wake-lock library if you need one.

### From AutoStarter-based code (`getAutoStartPermission`)

Replace the brand `switch` with `openSettings('autostart')` or `fix(oem.autostart item)`. Use
[`android-oem-settings`](https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/android-oem-settings) directly if you only need the intents (works in any JS
runtime, including a backend or an Expo config plugin).

## Packages in this repo

| Package | What | Licence |
|---|---|---|
| [`react-native-push-doctor`](https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/react-native-push-doctor) | Runtime `diagnose()` / `fix()`, hook, UI, config plugin, CLI | MIT |
| [`android-oem-settings`](https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/android-oem-settings) | Sourced dataset of Android OEM settings screens + ROM detection, pure TypeScript | MIT code, CC BY 4.0 data |
| [`react-native-push-doctor-miui`](https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/react-native-push-doctor-miui) | Opt-in Xiaomi MIUI / HyperOS autostart probe (non-SDK interfaces, returns `unknown` on failure) | MIT |

## For AI agents

- [`llms.txt`](https://github.com/farisbasha/react-native-push-doctor/blob/main/llms.txt) (short) and [`llms-full.txt`](https://github.com/farisbasha/react-native-push-doctor/blob/main/llms-full.txt) (the main READMEs, agent guide, CLI reference and changelog in one file)
- [`AGENTS.md`](https://github.com/farisbasha/react-native-push-doctor/blob/main/AGENTS.md): install, use, migrate, and a "user says X → do Y" decision tree
- Claude Code skills: [`skills/`](https://github.com/farisbasha/react-native-push-doctor/tree/main/skills) (copy a folder into `.claude/skills/` of your app)
- Machine output: `npx react-native-push-doctor --json` (schema in `cli/schema/report.schema.json`)

## Contributing

The most useful contribution is a **verified OEM record** from a real phone; the second is a sourced new screen.
See [CONTRIBUTING.md](https://github.com/farisbasha/react-native-push-doctor/blob/main/CONTRIBUTING.md). Security issues: [SECURITY.md](https://github.com/farisbasha/react-native-push-doctor/blob/main/SECURITY.md). Code of conduct:
[CODE_OF_CONDUCT.md](https://github.com/farisbasha/react-native-push-doctor/blob/main/CODE_OF_CONDUCT.md). Changes: [CHANGELOG.md](https://github.com/farisbasha/react-native-push-doctor/blob/main/CHANGELOG.md).

## Credits and licence

OEM screen data credits [dontkillmyapp.com](https://dontkillmyapp.com) (CC BY 4.0), AutoStarter, XXPermissions,
DeviceCompat and others; see the dataset's `attribution` and each package's `NOTICE`.

MIT © [Faris Basha](https://github.com/farisbasha). Dataset: CC BY 4.0.

## More from the maintainer

- [react-native-bg-timer-plus](https://github.com/farisbasha/react-native-bg-timer-plus): maintained drop-in
  replacement for `react-native-background-timer` (same API, New + Old Architecture, native cancel, drift-free
  intervals).
- [@howincodes/expo-dynamic-app-icon](https://github.com/farisbasha/expo-dynamic-app-icon): change the app icon
  at runtime in Expo apps (config plugin for iOS and Android).
