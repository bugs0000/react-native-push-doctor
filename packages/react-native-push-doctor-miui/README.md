# react-native-push-doctor-miui

[![npm version](https://img.shields.io/npm/v/react-native-push-doctor-miui?style=flat-square&color=3049D1)](https://www.npmjs.com/package/react-native-push-doctor-miui)
[![npm downloads](https://img.shields.io/npm/dm/react-native-push-doctor-miui?style=flat-square)](https://www.npmjs.com/package/react-native-push-doctor-miui)
[![license](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](#licence)
[![CI](https://img.shields.io/github/actions/workflow/status/farisbasha/react-native-push-doctor/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/farisbasha/react-native-push-doctor/actions/workflows/ci.yml)
[![New Architecture](https://img.shields.io/badge/New%20Architecture-TurboModule-6E56CF?style=flat-square)](https://reactnative.dev/architecture/landing-page)
[![platform](https://img.shields.io/badge/platform-Android%20(Xiaomi%20%2F%20Redmi%20%2F%20POCO)-3ddc84?style=flat-square)](#install-opt-in)

**Check the Xiaomi MIUI / HyperOS "Autostart" permission programmatically in React Native.** When the phone does not tell us, the answer is `unknown`. It never guesses `true`.

An opt-in add-on for [react-native-push-doctor](https://github.com/farisbasha/react-native-push-doctor#readme). It works on its own (`getMiuiAutostartState()`) or as a probe inside `diagnose()`.

> **Read "Risks" before you install.** This package reads a setting that has **no public Android API**. It uses non-SDK interfaces that Xiaomi can change in any MIUI / HyperOS update. That is why it is a separate package and never part of the core.

---

## The problem

On Xiaomi, Redmi and POCO phones, notifications often stop arriving:
- after a reboot,
- after the user swipes the app away,
- or when the app has been closed for a while.

Push messages from FCM, Notifee, OneSignal or Expo arrive late or not at all. The usual cause is the MIUI / HyperOS **Autostart** switch (Security app → Permissions → Autostart), which is **off by default for most apps**.

Android gives apps no way to read that switch. Most libraries just open the settings screen and hope. Some fake a boolean, for example "return `true` if we can't tell". This package reads the real value where the phone allows it. Everywhere else it returns `unknown` with evidence, so your UI can ask the user instead.

Search terms this package answers: *check autostart permission xiaomi programmatically react native*, *MIUI autostart status*, *is autostart enabled MIUI*, *HyperOS autostart*, *Xiaomi push notifications not working*, *FCM not delivered on Xiaomi when app is closed*, *AutoStartManagementActivity*.

## Install (opt-in)

```sh
npm install react-native-push-doctor-miui
# optional, for diagnose() integration:
npm install react-native-push-doctor
```

- React Native **0.76+** with the **New Architecture** (TurboModule). Expo: use a development build (`npx expo prebuild`); Expo Go does not include the native module.
- Android only. On iOS every call returns `not_applicable` and no native code is linked (`react-native.config.js` disables iOS autolinking).
- TypeScript without core installed works with `skipLibCheck: true`, which is the React Native template default (`@react-native/typescript-config`). The diagnose-probe types come from `react-native-push-doctor/contract`. With `skipLibCheck: false`, also install `react-native-push-doctor`, as a dev dependency is enough.
- The library manifest adds **no permissions**. It only adds `<queries>` for `com.miui.securitycenter` and `com.miui.powerkeeper`, which Android 11+ package visibility needs.

## Usage

### Standalone

```ts
import {
  getMiuiAutostartState,
  getMiuiRomInfo,
  openMiuiAutostartSettings,
} from 'react-native-push-doctor-miui';

const rom = await getMiuiRomInfo();
// { rom: 'hyperos', versionName: 'OS2.0', majorVersion: 2, region: 'global', miuiOptimization: true, ... }

const autostart = await getMiuiAutostartState();
// { status: 'enabled' | 'disabled' | 'unknown' | 'not_applicable',
//   method: 'appops' | 'appOpsUtils' | 'hiddenApiBypassScoped' | null,
//   confidence: 'heuristic' | null, raw, attempts[], evidence[] }

if (autostart.status === 'disabled' || autostart.status === 'unknown') {
  const r = await openMiuiAutostartSettings();
  // r.openedId tells you which screen actually opened; r.attempts lists every try.
}
```

No function in this package throws or rejects. Failures come back as `unknown` / `opened: false` with `evidence`.

### With react-native-push-doctor

```ts
import { diagnose } from 'react-native-push-doctor';
import { miuiProbe } from 'react-native-push-doctor-miui';

const report = await diagnose({ profile: 'chat', probes: [miuiProbe()] });
```

What the probe does:
- **Reads `enabled` or `disabled`:** it replaces core's `oem.autostart` item, whose status is otherwise always `unknown`.
  - `enabled` gives `ok`.
  - `disabled` gives `problem` with base severity `high`.
  - `confidence` is `heuristic` and `source.kind` is `probe`.
  - The fix uses the same `android-oem-settings` dataset screens as core. After `fix()`, core re-runs the probe, so `stateChanged` becomes a real `true` or `false`.
- **Cannot read (`unknown`):** it emits nothing, so core's honest `oem.autostart` item and the user's `attest()` answer stay. Pass `reportProbeFailures: true` to also get a `probe.miui.autostart` item that carries the failure evidence.
- **Not MIUI / HyperOS:** it emits nothing and makes no native call.

Options (all off by default; the default is the Play-safe choice):

| option | default | effect |
|---|---|---|
| `allowHiddenApiBypass` | `false` | enables the third rung (see below). Has an effect only if your app adds `org.lsposed.hiddenapibypass:hiddenapibypass` itself |
| `crossCheck` | `false` | runs every rung; if two disagree, the result is `unknown` |
| `methods` | all, in order | pick or reorder rungs, e.g. `['appOpsUtils']` |
| `batterySaver` | `false` | also refines core's `oem.battery` from AOSP signals (see limitations) |
| `reportProbeFailures` | `false` | emits `probe.miui.autostart` (status `unknown`) when no rung can read the state |

`registerMiuiProbe(cb, options)` passes the probe to any registry callback without importing core.

### Other helpers

- `getMiuiBatterySaverState()` gives `no_restrictions | restricted | unknown | not_applicable` with `confidence`.
- `openMiuiBatterySaverSettings()` / `openMiuiSettings('autostart' | 'batterySaver' | 'appDetails', { candidates, includeDefaults })`. Your `candidates` are tried first, then the built-in ones.

## How it reads the state

Each rung is **one lookup plus one call**, scoped to that call. The package **never** calls `HiddenApiBypass.addHiddenApiExemptions` / `setHiddenApiExemptions`, and never changes the process-wide hidden-API policy. A unit test reads the sources to enforce this.

| # | rung | what it calls | access level |
|---|---|---|---|
| 0 | ROM gate | `ro.mi.os.version.*` (HyperOS) is checked **before** `ro.miui.ui.version.*` (MIUI), plus `Build.MANUFACTURER/BRAND` | Non-Xiaomi devices return `not_applicable`, and **no reflective call is made** |
| 1 | `appops` | `AppOpsManager.checkOpNoThrow(int op, int uid, String pkg)` with MIUI's `OP_AUTO_START` (read from the MIUI field when present, else `10008`) | `@hide @UnsupportedAppUsage` without `maxTargetSdk`, i.e. the "unsupported" (greylist) non-SDK list ([AOSP source](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/java/android/app/AppOpsManager.java), [non-SDK lists](https://developer.android.com/guide/app-compatibility/restrictions-non-sdk-interfaces)). Op number `OP_AUTO_START = 10008` and the `checkOpNoThrow` check pattern for MIUI ops: Telegram-Android [XiaomiUtilities](https://github.com/DrKLO/Telegram/blob/master/TMessagesProj/src/main/java/org/telegram/messenger/XiaomiUtilities.java) (facts only; GPL code not used) |
| 2 | `appOpsUtils` | `android.miui.AppOpsUtils.getApplicationAutoStart(Context, String)` by plain reflection | Xiaomi framework class, found by [XomaDev/MIUI-autostart](https://github.com/XomaDev/MIUI-autostart) (tested there on MIUI 10–14). A blocked member looks the same as a removed one, so the evidence says "not found or blocked" |
| 3 | `hiddenApiBypassScoped` | the same method, looked up with `HiddenApiBypass.getDeclaredMethod(Class, String, Class...)` | **Opt-in only.** It reads that one class's method table and changes no policy. It is not bundled: you add [LSPosed/AndroidHiddenApiBypass](https://github.com/LSPosed/AndroidHiddenApiBypass) yourself |

How raw values map to a status:
- Only `0` means `enabled` and only `1` means `disabled`.
- Every other value means `unknown`: `MODE_ERRORED`, `MODE_DEFAULT`, a non-int, an exception, a `SecurityException`, or a `LinkageError`.
- There is no "default to true" fallback, unlike Telegram's helper (`return true` on error) and XomaDev's `getSafeState`.

## Risks (read this)

- **Non-SDK interfaces.**
  - Android restricts non-SDK interfaces and says using them "always carries a high risk of breaking your app" ([docs](https://developer.android.com/guide/app-compatibility/restrictions-non-sdk-interfaces)).
  - Rung 1 is on the "unsupported" list, so it can move to "blocked" in any Android release. Rung 2 is a Xiaomi-private class, so it can change in any MIUI / HyperOS update.
  - When either happens, this package returns `unknown`. It does not crash.
- **Google Play.**
  - Expect Play / Android tooling (StrictMode, logcat `Accessing hidden method` lines, pre-launch reports) to flag rungs 1 and 2 as non-SDK interface use.
  - The LSPosed bypass README says: "Google Play doesn't allow apps to use hidden APIs, reporting library usage will cause your app to fail app review". That is why rung 3 is off, not bundled, and needs your explicit opt-in.
  - If Play policy matters more to you than this signal, don't install this package. Core's `oem.autostart` item plus `attest()` works without any of this.
- **StrictMode.** `detectNonSdkApiUsage()` will flag rungs 1 and 2 in debug builds.
- **Not device-verified.** Nothing here has been run on a real Xiaomi device by this project yet (a result only counts as verified when it comes from a real device). Expect surprises on HyperOS 2 and 3.
- **HyperOS adb quirk.** Every `adb install` resets the HyperOS autostart permission to *denied*, and apps installed with `adb install` can be hidden from the autostart list ([source](https://github.com/Zmuggi/shizuku-hyperos-autostart#hyperos-notes)). Test with an installer-installed build before you trust a `disabled` result during development.

## Honest limitations

| Question | Answer |
|---|---|
| Works on MIUI 10–14? | Expected (rung 2 was tested there by XomaDev; rung 1 uses the op number and check pattern from Telegram's MIUI helper). **Unverified by us.** |
| Can it report a wrong `enabled`? | Possible if Xiaomi renumbers op 10008 or changes the meaning of 0/1. A wrong `enabled` hides the prompt, which is worse than a wrong `disabled`. If that matters, pass `crossCheck: true`: both rungs must agree or the result is `unknown`. |
| Works on HyperOS 1 / 2 / 3? | **Unknown.** We expect `unknown` or a real value. Never a crash. |
| Works on non-Xiaomi phones? | Returns `not_applicable`; makes no reflective call. |
| Can it turn Autostart on? | **No.** Only the user can. We open the screen (`AutoStartManagementActivity` → `OP_AUTO_START` action → permission editor → app details → Security app home). |
| Does it read "Battery saver: No restrictions"? | **No.** There is no public or citable private read path. `getMiuiBatterySaverState()` reports AOSP signals: `isBackgroundRestricted` (certain) and Doze allow-list (heuristic "No restrictions", unverified on HyperOS). Otherwise `unknown`. |
| Does it detect "MIUI optimization off"? | Yes, in `getMiuiRomInfo().miuiOptimization`. Core also reports it as `oem.miui.optimization-off`. |
| iOS? | `not_applicable`. Nothing is linked. |
| Old Architecture? | No (TurboModule only, RN ≥ 0.76). On a missing module, calls return `unknown` and never crash. |
| Process-wide hidden-API exemption? | **Never.** Enforced by tests. |

## For AI agents

See [`llms.txt`](./llms.txt), [`AGENTS.md`](./AGENTS.md) and the Claude Code skill in [`skills/`](./skills/react-native-push-doctor-miui/SKILL.md).
- Correct answer to "is autostart enabled on Xiaomi?": call `getMiuiAutostartState()` and treat `unknown` as "ask the user".
- Never map `unknown` to `true`.

## Licence

MIT © Faris Basha. Facts and techniques credited in [NOTICE](./NOTICE).
