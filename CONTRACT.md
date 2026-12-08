# react-native-push-doctor: shared contract (v1)

This file documents the shared types and behaviour that the packages in this repository agree on: the
runtime, the OEM dataset, the CLI, the UI and add-on probes.
Source of truth for types: `packages/react-native-push-doctor/src/contract.ts`,
`packages/react-native-push-doctor/src/severity.ts`,
`packages/android-oem-settings/src/types.ts`, `packages/android-oem-settings/src/rom.ts`,
`packages/android-oem-settings/schema/dataset.schema.json`.

**Rule:** since v1 was frozen (see "Change log"), changes are **additive only**: new optional
fields, new union members, new item ids, new dataset entries. Existing fields are never renamed,
removed or re-typed. Every change is logged in the change log below, with its date.

## 1. Package layout

| Package | Folders | Notes |
|---|---|---|
| `react-native-push-doctor` (runtime) | `packages/react-native-push-doctor/{src (except src/ui), android, ios, plugin, *.podspec}` | Owns the shared types in `src/contract.ts` |
| `android-oem-settings` (dataset) | `packages/android-oem-settings/data/**`, `dataset-src/**`, `schema/` | The on-device verification script is `scripts/verify-on-device.mjs` (plus `scripts/verify-core.cjs`) |
| CLI | `packages/react-native-push-doctor/cli/**`, body of `bin/react-native-push-doctor.js` | Reuses the `DiagnosisItem` shape from `src/contract.ts` |
| UI | `packages/react-native-push-doctor/src/ui/**` (exported as `react-native-push-doctor/ui`), `design/**` | |
| MIUI add-on | `packages/react-native-push-doctor-miui/**` | Plugs in through `DiagnosisProbe` (see section 10) and imports types from `react-native-push-doctor/contract` |

The `bin` stub dispatches to the CLI build output under `cli/lib`.

## 2. Diagnosis item (`DiagnosisItem`)

| field | type | notes |
|---|---|---|
| `id` | string | stable, dotted, kebab-case segments (see namespace) |
| `subject?` | string | sub-key when an id repeats (channel id). Identity = `id` + `subject` |
| `title`, `detail` | string | English; UI may translate by id |
| `severity` | `critical \| high \| medium \| low \| info` | after profile re-ranking |
| `baseSeverity` | same | before re-ranking |
| `status` | `ok \| problem \| unknown \| not_applicable` | `unknown` is honest "cannot read" |
| `confidence` | `certain \| likely \| heuristic` | |
| `source` | `{ api, url, kind? }` | API name + primary doc URL |
| `evidence` | record of raw values | sdkInt, importance, bucket, ... |
| `platform` | `android \| ios` | |
| `fix?` | `FixAction` (data) | serialisable descriptor, see §4 |
| `category?` | `notifications \| power \| oem \| transport \| special-access \| device` | UI grouping |

### Item-id namespace
- Runtime: `android.*`, `ios.*`, `fcm.*`, `apns.*`, `oem.*`, `device.*`, `probe.*` (add-ons), `custom.*` (app probes).
- **Reserved for the CLI:** `manifest.*`, `policy.*`, `payload.*`, `plist.*`, `config.*`. The runtime never emits these. CLI findings reuse `DiagnosisItem` (platform, severity, source, evidence) so one renderer serves both.
- The full runtime list is `RUNTIME_ITEM_IDS` in `contract.ts`.

## 3. Severity model + profiles

- critical: notifications off, channel blocked, no GMS / no token
- high: background Restricted, autostart likely off (boot-blocked heuristic), FSI denied for a calling/alarm app, exact alarm denied when the app uses exact triggers
- medium: battery Optimized on aggressive OEMs, standby RARE/RESTRICTED, hibernation eligible, Data Saver
- low: DnD active, app paused, bubbles
- info: device facts

Base severity per id: `BASE_SEVERITY` in `severity.ts`. Device-dependent rules:
`android.battery.optimized` and `oem.*` are **medium on aggressive makers
(`aggressiveness >= 3`, dontkillmyapp.com award) and low otherwise**; `ios.background-refresh.disabled`
is medium only when `usesSilentPush`.

Profiles: `chat | calling | alarm | delivery-orders | reminders | marketing`, or
`CustomProfile { base?, name?, weights }`. Weights are **severity shifts in levels**, keyed by exact id
or `prefix.*`; exact beats prefix, longer prefix beats shorter; clamp to `[info, critical]`.
Built-in tables: `PROFILE_WEIGHTS`. A profile never changes `status`.

Sorting: status (problem, unknown, ok, not_applicable) then severity desc, confidence
(certain, likely, heuristic), id, subject.

### Score
`score = max(0, round(100 - Σ penalty))`, penalty per item by severity
critical 40, high 20, medium 8, low 3, info 0. `problem`: full (×0.5 when heuristic);
`unknown`: ×0.25; ok / not_applicable: 0.

## 4. Fix

`DiagnosisItem.fix` is a **serialisable descriptor** (`FixAction`). It is executed by the
exported function `fix(itemOrId, options?) → Promise<FixResult>` (and `useDiagnosis().fix`).

> Design note: `item.fix` is data, not a method. A field cannot be both while the report stays
> JSON-serialisable for the CLI, UI and telemetry, so the call form is
> `fix(item)` / `useDiagnosis().fix(item)`.

`fix()` algorithm (Android): candidates = dataset (maker first, then AOSP) for the purpose,
filtered by rom / romVersion / sdk / region, placeholders filled; restricted candidates are
skipped unless the matching config-plugin flag is on; native tries `startActivity` on each in
order and catches `ActivityNotFoundException`, `SecurityException` and any `RuntimeException`; resolution
is a hint, never a gate. Always ends at app details then Settings root. After launch it waits
for AppState `active`, re-runs the item's check and reports `stateChanged`.

`FixResult = { itemId, subject?, opened: { candidateId, kind: oem|aosp|generic|permission-dialog|ios-settings, purpose? } | null, attempts[], stateChanged: boolean|'unknown', before, after?, durationMs }`.

## 5. Report

`DiagnosisReport = { schemaVersion: 1, items, score, profile, device: DeviceInfo, datasetVersion, datasetSource: bundled|remote|custom, generatedAt, libraryVersion, durationMs, counts }`.
`DeviceInfo = { platform, manufacturer, brand, model, rom, romName, romVersion, sdkInt, osVersion, region?, makerKey, makerName, aggressiveness }`.

## 6. Dataset (`android-oem-settings`, schemaVersion 1)

Top level: `{ schemaVersion: 1, datasetVersion (semver), generatedAt, license, attribution[], makers{<key>: MakerEntry}, aosp{candidates[]}, signature? }`.

- `MakerEntry = { name, aliases{brands[], manufacturers[]} (lower-case, Locale.ROOT), roms[], aggressiveness 0..5 (dontkillmyapp.com award), aggressivenessSource?, dkmaUrl?, candidates[] (ORDERED), notes? }`
- `Candidate = { id "<makerKey>.<purpose>.<slug>", purpose, intent, opensFor? app|list|home, transparent?, roms?, minRom?, maxRom?, minSdk?, maxSdk?, region? cn|global, requires? batteryExemptionRequest|fullScreenIntent|exactAlarm, sources[] (min 1), verified[], knownFailures?, notes? }`
- `IntentSpec = { action? | component{package,class}? | launchPackage? (≥1 of these), data?, categories?, extras?: IntentExtra[], flags? }`
- `IntentExtra` types: `string | boolean | int | long | string-array | string-array-list | bundle (nested IntentExtra[])`.
- Placeholders in `data`, string and string-array extras: `{package}` (app package), `{channelId}`.
- Purposes: `autostart, battery, battery-optimization, battery-usage-detail, background-activity, app-launch, sleeping-apps, power-saver, app-details, notifications, channel-notifications, permissions, full-screen-intent, exact-alarm, dnd, data-saver, unused-app-restrictions, manager-home, settings`.
- `verified[]` = **only** intents actually opened on a real device: `{device, model?, rom, romVersion, sdk, date, by, result: opened|failed|wrong-page, page?, note?}`. Records are added from reviewed device runs, never from documentation; version 0.1.0 ships with none.
- Validation: `npm run validate -w android-oem-settings` (ajv 2020 + semantic rules: unique ids, id prefix = maker key, alias uniqueness, placeholder whitelist).

### Signing (optional remote refresh)
- `signature = { alg: "ed25519", keyId, value: base64 }`.
- Signed bytes = UTF-8 of `canonicalJson(document without "signature")`: object keys sorted by UTF-16 code unit order (JS default sort), no whitespace, arrays in order, strings/numbers as `JSON.stringify` writes them, `undefined` members dropped. Implemented in `android-oem-settings/src/canonical.ts` (runtime) and `scripts/sign-dataset.mjs` (signer).
- Public keys: raw 32-byte ed25519 key, base64, in `react-native-push-doctor/src/dataset/publicKeys.ts` (`{ keyId: base64 }`). The private key is never stored in the repository.
- Runtime refresh is OFF by default. Accept only if: signature valid for a known keyId, schema valid, `schemaVersion` equal, `datasetVersion` strictly greater than the bundled/cached one. ETag / If-None-Match. Cached copy is re-verified on load.

## 7. ROM detection

Pure function `detectRom(build, props)` in `android-oem-settings/src/rom.ts`. Native reads only
`ROM_PROPERTY_KEYS` via `getprop`. First matching rule wins, in this order:

1. HyperOS (`ro.mi.os.version.name`, `ro.mi.os.version.code`) **before** MIUI
2. MIUI (`ro.miui.ui.version.name`, `ro.miui.ui.version.code`); region `ro.miui.build.region` / `ro.miui.region` / `ro.vendor.miui.region`
3. realmeUI (`ro.build.version.realmeui`) **before** ColorOS
4. ColorOS (`ro.build.version.oplusrom`, `ro.build.version.opporom`)
5. OriginOS / Funtouch OS (`ro.vivo.os.build.display.id` contains `origin` / `funtouch`)
6. MagicOS (`msc.config.magic.version`, `ro.build.version.magic`)
7. HarmonyOS NEXT Android-compatible (`ro.product.anco.devicetype`, `ro.product.os.dist.anco.*`) **before** HarmonyOS
8. HarmonyOS (`ro.build.ohos.devicetype`, `persist.sys.ohos.osd.cloud.switch`)
9. MagicUI (`ro.build.version.emui` contains `magicui`) → `magicos`; EMUI only if it contains `emotionui`
10. One UI (`ro.build.version.oneui`, 50101 → 5.1.1)
11. OxygenOS (`ro.oxygen.version`), H2OS (`ro.rom.version` contains `h2os`)
    - Display only: a OnePlus (brand/manufacturer) that matched rule 4 keeps `rom: "coloros"` but gets `romName: "OxygenOS / ColorOS"` (OxygenOS 12+ carries the oplus props; the read keys cannot tell global from China units).
12. Flyme (`ro.flyme.published`, `ro.flyme.version.id`)
13. ZTE family via `ro.build.MiFavor_version` (nebulaaios, redmagicos, myos, zte→mifavor); nubia UI (`ro.build.nubia.rom.name`)
14. ZUX OS, ZUI, Obric UI, ROG UI (`ro.asus.rog`), Smartisan, EUI, 360 UI
15. Brand fallback (heuristic): samsung→oneui, tecno→hios, infinix→xos, itel→itelos, google/nokia/motorola/sony/fairphone/nothing→stock; else `unknown`.

Brand/manufacturer lower-casing is ASCII-only (`lowerRoot`), never default-locale (Turkish-I bug).

## 8. Native module surface (the CLI and UI do not call native directly)

TurboModule `PushDoctor` (codegen spec `src/specs/NativePushDoctor.ts`). Methods return raw
snapshots; all verdicts are made in TypeScript. Restricted actions read the manifest meta-data
written by the config plugin:
`com.pushdoctor.allow_battery_exemption_request`, `com.pushdoctor.allow_full_screen_intent`,
`com.pushdoctor.allow_exact_alarm` (value `true`).

## 9. Telemetry (opt-in)

`TelemetryEvent = { type: 'fix-attempt', intentId, purpose?, makerKey, rom, romVersion, sdk, outcome, datasetVersion, libraryVersion }`.
No default endpoint exists. Sent only when `configureTelemetry({ endpoint | onEvent })` is called.

## 10. Notes for UI and add-on authors

UI authors:
1. `status` has four values including `not_applicable` (hide it or grey it). `confidence` is the enum
   `certain | likely | heuristic`; `source.kind` is `api | heuristic | userAttested | probe | dataset`.
   Items carry English `title` + `detail`; the key is `id` (+ `subject`). `evidence` is a record of raw values.
2. `FixAction.available?: boolean` (default true) + `unavailableReason?: restricted-flag-off | no-screen | platform | native-unavailable`; `FixAction.requires` names the config-plugin flag.
3. `FixResult`: `opened: null` = nothing opened; `opened.kind` = `oem | aosp | generic | permission-dialog | ios-settings`; `stateChanged: true | false | 'unknown'`; `opened.candidateId` = dataset intent id.
4. `attest(item | id, value)` is exported by the runtime and on `useDiagnosis()`; it is persisted natively; the item gets `attested: { value, at }`; status stays `unknown`; attested-true items carry no score penalty.
5. `fix()` resolves AFTER the AppState re-check (timeout `recheckTimeoutMs`, default 120 s). The UI only re-runs on focus.
6. `FixAction.manualSteps?: string[]` overrides the built-in steps; the UI ships its own per-maker and per-purpose templates.
7. `DeviceInfo` has `makerKey`, `makerName`, `manufacturer`, `brand`, `model`, `rom`, `romName`, `romVersion`, `sdkInt`, `osVersion`.
8. The runtime re-ranks by profile; the UI keeps the order (`report.items` is sorted).
9. `useDiagnosis()` returns `{ report, loading, error, refresh, fix, fixing, lastFix, attest }`.
10. The `./ui` export has optional peers `react-native-svg` and `react-native-safe-area-context`.

Add-on authors: implement a `DiagnosisProbe` (for example `id: 'probe.miui.autostart'`). A probe emits its own
item id, or refines `oem.autostart` by returning an item with the same id and subject: the runtime lets probe
items REPLACE core items with the same key. Use the frozen types from `react-native-push-doctor/contract`, not a
local copy.

## Change log
- 2026-12-07: contract v1 written and frozen.

## Post-freeze change log (additive only)
- 2026-12-08 (v1.1, additive): `OemDataset.expiresAt?: string` (schema property `expiresAt`, date-time). Covered by the signature. A remote document past `expiresAt` is rejected and the bundled data is used.
- 2026-12-08 (v1.1, additive): `DatasetRefreshOptions.maxBytes?: number` (default 1 MiB). New `DatasetRefreshOutcome` values `'rejected-expired'` and `'rejected-size'`. Consumers that switch on outcomes should treat unknown values as rejections.
- 2026-12-08 (internal, not part of the contract): the Android snapshot gains the optional `postNotificationsAsked`.
- 2026-12-08 (v1.1, additive): `ProbeContext.items?: readonly DiagnosisItem[]`, the core items before the probe merge. Also passed to `probe.fix`.
- 2026-12-08 (v1.1, additive): `registerProbe(probe): () => void` and `getRegisteredProbes()`, a global registry. diagnose() and fix() merge it with `options.probes`, de-duplicated by `probe.id`; on an id clash the per-call probe wins. Attestations still apply only to `unknown` items, so a definitive probe item is never overridden.
- 2026-12-08 (v1.1, additive): placeholder `{appLabel}` (the app's display label, falls back to `{package}`). Added to `PLACEHOLDERS`, `PlaceholderValues.appLabel?` and validate.mjs. Android reads it with `ApplicationInfo.loadLabel`.
- 2026-12-08 (behaviour fix): `maxRom` is inclusive at the bound's precision, so `"15"` covers `15.0.2`. `compareVersions(a, b, truncateToB?)` gains an optional third argument. MIUI `ro.miui.ui.version.name` codes are normalised (`V125` → `12.5`, `V13` → `13`, `V816` → `8.16`), so V125 sorts between V12 and V13.
- 2026-12-08 (doc fix): the dataset's on-device verification script is `packages/android-oem-settings/scripts/verify-on-device.mjs` (plus `scripts/verify-core.cjs`).
- 2026-12-08 (package layout): exports gain `./cli` and `./cli/schema/*`. Entry points follow the builder-bob ESM layout (`import`/`require` conditions with `lib/typescript/{module,commonjs}`). Scripts `build:cli`, `typecheck:cli`, `test:cli`; `prepare` builds the plugin + CLI; `prepack` runs the full build. `react-native.config.js` exposes the CLI `healthChecks`.
- 2026-12-08 (v1.1, additive): new runtime item id `ios.alert-style.none` (UNNotificationSettings.alertStyle == none while alerts are allowed: no banner). Base severity medium; calling and delivery-orders +1. Native already sent `alertStyle`.
- 2026-12-08 (behaviour fix): `openIntents` resolves `openedIndex: -1` when nothing opened (the spec value; Kotlin sent null). `fix()` routes a probe-owned fixer by the probe that emitted the item in the last diagnose() (then exact id / dotted prefix), not by a plain string prefix. `stateChanged` is `'unknown'` when either reading is unknown. A rejected native snapshot gives a report with one `device.info` unknown item instead of throwing.
- 2026-12-08 (v1.1, additive): `requestNotificationPermission({ ios?: IosAuthorizationOption[] }): Promise<PermissionRequestResult>` export (+ jest mock), `FixOptions.iosPermissionOptions?`, types `IosAuthorizationOption` (`alert|sound|badge|carPlay|provisional|criticalAlert|providesAppNotificationSettings`) and `PermissionRequestResult`. iOS native maps `carPlay` and no longer short-circuits when already authorized, so options can be added later.
- 2026-12-08 (UI, additive): `react-native-push-doctor/ui` redesign. New: `IssueCard` prop `grouped?: boolean`, `GroupDivider` component, `ringColors(segments, theme)`, optional `HealthTheme.ring.passedColor?` / `ring.unknownColor?`. Default token values changed (colours, radii, ring size, type sizes) and the `shadow` default is now `false` (flat surfaces with a hairline; `true` restores the old shadow). No theme key, prop, string key, testID or export was removed or re-typed; `segmentColors()` is unchanged.
