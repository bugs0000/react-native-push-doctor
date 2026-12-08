# android-oem-settings

[![npm version](https://img.shields.io/npm/v/android-oem-settings?style=flat-square&color=3049D1)](https://www.npmjs.com/package/android-oem-settings)
[![npm downloads](https://img.shields.io/npm/dm/android-oem-settings?style=flat-square)](https://www.npmjs.com/package/android-oem-settings)
[![license](https://img.shields.io/badge/license-MIT%20%2B%20CC%20BY%204.0-blue?style=flat-square)](#licence)
[![CI](https://img.shields.io/github/actions/workflow/status/farisbasha/react-native-push-doctor/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/farisbasha/react-native-push-doctor/actions/workflows/ci.yml)
[![runtime](https://img.shields.io/badge/runtime-any%20JS%20(no%20React%20Native%20needed)-555?style=flat-square)](#use)

**Your push notifications or background work stop on Xiaomi, Samsung, OPPO, vivo or Huawei phones, and you need to send the user to the right settings screen.** This package is a versioned, sourced dataset of those screens: autostart, battery optimisation, power manager, background activity, app launch, sleeping apps, plus a notification-settings fallback. Each screen comes as an ordered list of candidate intents, and a few tiny TypeScript helpers pick the right ones for the user's phone.

- 29 makers, 174 maker candidates + 22 stock-Android (AOSP) candidates, 390 source citations. Every candidate has at least one source: a pinned GitHub permalink, a dontkillmyapp.com page, an OEM doc or developer.android.com.
- The order covers ROM generations: HyperOS before MIUI, `com.oplus.battery` before `com.coloros.*` before `com.oppo.*`, `com.hihonor` before `com.huawei`, One UI before legacy Samsung.
- `verified[]` records exist only where a real device opened the screen. Today that is **Samsung (One UI 5.1, SDK 33)**: 21 Samsung and AOSP screens opened on a Galaxy A22. Every other maker is **unverified**. Nothing is marked "works" because a blog post said so; [your device run](#verified-on-real-devices) can change that.
- Known copy-paste typos found across the ecosystem have been fixed and documented: `fuelga498` / `fuelgaurd` → `fuelgaue`, `oppoguardelfr` → `oppoguardelf`, the Meizu `SHOW_APPSEC` action used as a class name, and Honor `com.huawei` vs `com.hihonor`.
- Per-maker manual steps written in our own words, a dontkillmyapp-style "worst first" ranking, and links out.
- No React Native needed. It works in any JS runtime, including a backend, CLI or Expo config plugin.

Used by [`react-native-push-doctor`](https://github.com/farisbasha/react-native-push-doctor#readme) for `diagnose()` / `fix()`.

## Questions this answers

- "autostart intent xiaomi" / "MIUI autostart permission intent" / "HyperOS autostart settings intent"
- "open battery optimization settings oppo" / "ColorOS startup manager intent" / "com.oplus.battery StartupAppListActivity"
- "realme auto launch settings", "OnePlus battery optimization reset", "vivo background power consumption allow", "iQOO autostart"
- "Huawei protected apps intent", "EMUI app launch manage manually", "Honor MagicOS startup manager"
- "Samsung sleeping apps / deep sleeping apps / never sleeping apps intent", "One UI battery usage per app"
- "dontkillmyapp react native", "react-native-autostart alternative", "notifications not received when app is killed on Xiaomi"
- "ActivityNotFoundException com.miui.securitycenter", "SecurityException starting com.oplus.battery activity"

## Why a dataset instead of another copied list

Most libraries that open OEM settings screens carry a hard-coded `brand → [ComponentName]` switch, and most of
those lists descend from [AutoStarter](https://github.com/judemanutd/AutoStarter) (last commit July 2021).
Five libraries listing the same component is one source, not five confirmations. Facts below are from each
project's source as of 7 Dec 2026.

| | **android-oem-settings** | Typical copied list (AutoStarter and its descendants) |
|---|---|---|
| Format | Versioned JSON + JSON Schema, semver, signed refresh possible | Code (`switch` on brand) |
| Sources | Every candidate cites a pinned permalink or doc (390 citations); the build fails if the cited text is missing | No per-entry citations |
| ROM generations | Ordered newest first (HyperOS before MIUI, `com.oplus` before `com.coloros` before `com.oppo`), filtered by ROM, ROM version, SDK and region | One list per brand |
| Maker matching | Brand first, then manufacturer (POCO/Redmi → Xiaomi, iQOO → vivo, old HONOR phones → Honor), locale-safe | `Build.BRAND.toLowerCase()`; the default locale breaks on Turkish devices (AutoStarter [#66](https://github.com/judemanutd/AutoStarter/issues/66)) |
| Android 11+ package visibility | `<queries>` can be generated from the real package names in the data | AutoStarter declares prefixes such as `com.samsung.android` that are not real package names |
| Purpose of each screen | Explicit `purpose` + `opensFor` (list or app page) | Mixed (AutoStarter [#81](https://github.com/judemanutd/AutoStarter/issues/81) "Mistaking Battery Optimization for Autostart") |
| Real-device evidence | `verified[]` records (device, ROM, version, SDK, date, who, result); Samsung One UI 5.1 recorded so far | No per-entry verification metadata |
| Licence | MIT code, CC BY 4.0 data | MIT / Apache-2.0 code |

## Install

```sh
npm install android-oem-settings
```

## Use

```ts
import { getCandidates, getManualSteps, detectRom } from 'android-oem-settings';

// Build fields + getprop values come from your native side (react-native-push-doctor reads them for you).
const rom = detectRom({ brand: 'Redmi', manufacturer: 'Xiaomi' }, { 'ro.mi.os.version.name': 'OS2.0' });

const hits = getCandidates({
  manufacturer: 'Xiaomi',
  brand: 'Redmi',
  rom: rom.rom,              // 'hyperos'
  romVersion: rom.romVersion, // '2.0'
  sdkInt: 34,
  purpose: 'autostart',
  packageName: 'com.example.app', // fills {package}
  withFinalFallbacks: true,       // ...then app details, then Settings
});

for (const hit of hits) {
  // try startActivity(hit.intent); on ActivityNotFoundException / SecurityException, go to the next one
}

// When no screen opens (or to show text next to the button):
getManualSteps('xiaomi', 'autostart', 'Example').steps;
```

Rules the helpers apply:

1. Maker candidates come first, then AOSP. Within each group the dataset order is used, which runs newest ROM first.
2. Candidates are filtered by `roms`, `minSdk` / `maxSdk`, `minRom` / `maxRom` and `region`. An unknown ROM version ignores the version bounds instead of dropping candidates.
3. The maker is matched by **brand first**, then manufacturer, so POCO/Redmi map to Xiaomi, iQOO to vivo, and an old HONOR phone with manufacturer HUAWEI maps to Honor.
4. Candidates that need a Play-policy-sensitive permission (`requires`, e.g. the `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` dialog) are **skipped** unless you pass that flag in `enabledFlags` (`'batteryExemptionRequest'`, `'fullScreenIntent'`, `'exactAlarm'`). They are listed in `queryCandidates().skippedRestricted`.
5. Related purposes follow, flagged `related: true`: autostart ↔ app-launch, background-activity → battery-usage-detail, sleeping-apps → battery.
6. Identical intents are tried only once. When an OEM row and an AOSP row are the same, the OEM row is kept.

`queryCandidates()` returns the same list plus the matched maker, the ROM and the skipped ids.

## Exports

| Export | What |
| --- | --- |
| `dataset` (default) | The bundled `data/dataset.json`, typed `OemDataset` |
| `getCandidates`, `queryCandidates`, `purposesWithOemScreens` | Candidate selection (above) |
| `detectRom`, `ROM_DETECTION_RULES`, `ROM_PROPERTY_KEYS`, `normaliseRomVersion`, `compareVersions` | ROM detection from getprop values; the rule order is part of the contract |
| `findMaker`, `selectCandidates`, `fillIntent`, `referencedPackages` | Lower-level selection (frozen contract) |
| `guidance`, `getManualSteps`, `getRanking`, `getMakerGuidance` | Human steps, risk ranking, links (`data/guidance/guidance.json`) |
| `validateDataset`, `assertValidDataset`, `isAcceptableUpdate`, `compareSemver` | Zero-dependency validation and update gate (same rules as the JSON Schema) |
| `canonicalJson`, `signingPayload` | Canonical form for the ed25519 signature |
| `android-oem-settings/dataset.json`, `/guidance.json`, `/schema/*.json` | Raw files |

## Data model (short)

```jsonc
"xiaomi": {
  "name": "Xiaomi", "aliases": { "brands": ["xiaomi", "redmi", "poco"], "manufacturers": ["xiaomi"] },
  "roms": ["hyperos", "miui"], "aggressiveness": 5,
  "candidates": [{
    "id": "xiaomi.autostart.securitycenter",
    "purpose": "autostart",
    "intent": { "component": { "package": "com.miui.securitycenter", "class": "com.miui.permcenter.autostart.AutoStartManagementActivity" } },
    "opensFor": "list",
    "roms": ["hyperos", "miui"],
    "sources": [{ "name": "...", "url": "https://github.com/<repo>/blob/<sha>/<path>#L<line>", "retrieved": "2026-12-07" }],
    "verified": []
  }]
}
```

The full schema is in `schema/dataset.schema.json` (JSON Schema 2020-12, closed objects). Versioning:

- `datasetVersion` follows semver. Adding candidates or verification records is a minor or patch bump. Changing the meaning of a field needs a new `schemaVersion`.
- `generatedAt` is the build date.
- A remote refresh is only accepted when it is signed, valid, has the same `schemaVersion` and a strictly newer `datasetVersion` (`isAcceptableUpdate`).

## Verified on real devices

A record in `verified[]` means `scripts/verify-on-device.mjs` launched that exact intent on a real phone and a
person checked which page opened. Records are never written by hand or taken from documentation.

| Maker | Device, ROM, SDK | Result |
|---|---|---|
| Samsung, plus the AOSP screens | Galaxy A22 (SM-A226B), One UI 5.1, SDK 33 | 21 opened the right page. 7 did not exist on this global ROM (the China-ROM and legacy Samsung paths, and the API 34-only full-screen intent page). 1 opened the wrong page (`aosp.dnd.policy-access-detail` lands on the general Do Not Disturb page). |
| The other 28 makers (Xiaomi, OPPO, vivo, Huawei, Honor, OnePlus, realme, ...) | none yet | Unverified. Candidates are sourced, not device-tested. |

A failed record is still useful: it tells the next app to skip that candidate on that ROM. To add a run for your
phone, you need `adb` and any app of your own on the device:

```sh
node scripts/verify-on-device.mjs --package com.your.testapp --dry-run          # see what would run
node scripts/verify-on-device.mjs --package com.your.testapp --by "your-github-name"
```

Then open a pull request with the results file. The full steps are in
[CONTRIBUTING](./CONTRIBUTING.md#adding-verified-records-device-run).

## Where the data comes from

The data is edited in `dataset-src/*.mjs` and built with `npm run build:data`. Each citation names a reference file at a pinned commit plus a short **needle**, the exact text to find in it. The build looks the needle up and writes the line number into the permalink, so a typo in our data fails the build. Resolved lines are cached in `dataset-src/source-lines.lock.json`, so CI can rebuild without the reference clones.

Sources include:

- dontkillmyapp.com (CC BY 4.0) and its `DontKillMyAppOptimizations` code
- AutoStarter, notifee, XXPermissions (Apache-2.0: facts only, see NOTICE), react-native-notify-kit, react-native-background-guardian
- Disable-Battery-Optimizations, auto_start_flutter, capacitor-dont-kill-my-app
- Real apps that ship these intents: Threema, Traccar, Pano Scrobbler, Szkolny and others. Copyleft repos are used for facts only; no code was copied.
- A `com.oplus.battery` 1.2.5 manifest (Android 15) for the OPLUS screens and their permission guards
- The OPPO developer doc on background running, and developer.android.com

## Signed bundles (remote refresh)

```sh
PUSH_DOCTOR_SIGNING_KEY=/outside/the/repo/private.pem PUSH_DOCTOR_SIGNING_KEY_ID=pd-dataset-2026-12 npm run bundle:sign
```

This checks that the data is fresh, validates it, signs with ed25519 (`node:crypto`), verifies the result with the public key and writes `dist/dataset.signed.json`, `.sha256` and `manifest.json`. The private key is only read from the environment path. It is never committed. The keypair under `src/__tests__/fixtures/` is a public **TEST-ONLY** key.

## For AI agents

[`llms.txt`](./llms.txt), [`llms-full.txt`](./llms-full.txt), [`AGENTS.md`](./AGENTS.md) and the Claude Code skill in
[`skills/android-oem-settings`](./skills/android-oem-settings/SKILL.md). Rule of thumb: try candidates in order, catch
`ActivityNotFoundException` and `SecurityException`, and never claim a screen is "verified" without a device record.

## Licence

- Code: MIT (`LICENSE`).
- Data (`data/**`, `dataset-src/**` facts): CC BY 4.0 (`LICENSE-DATA`). Attribution: "android-oem-settings contributors, dontkillmyapp.com (CC BY 4.0)".
- See `NOTICE` for third-party facts.
