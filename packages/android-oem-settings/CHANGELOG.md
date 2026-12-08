# Changelog

All notable changes to `android-oem-settings` (code and dataset) are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). The dataset's own `datasetVersion` follows the same
rules: patch = verification records or sources only, minor = new candidates or makers, major = breaking data change.

## [Unreleased]

## [0.1.0] - 2026-12-08

First public release. `datasetVersion` 0.1.0, `schemaVersion` 1.

### Added

- Dataset of Android settings screens for 29 makers: 174 maker candidates and 22 stock-Android (AOSP)
  candidates, with 390 source citations (pinned permalinks, dontkillmyapp.com, OEM and Android docs).
- Purposes: autostart, battery, battery optimisation, per-app battery page, background activity, app launch,
  sleeping apps, power saver, notifications, channel notifications, permissions, full-screen intent, exact alarm,
  Do Not Disturb, Data Saver, unused-app restrictions, manager home, app details, settings.
- ROM detection from system properties (HyperOS before MIUI, realme UI before ColorOS, HarmonyOS NEXT before
  HarmonyOS, MagicOS, EMUI, One UI, Funtouch / OriginOS, HiOS / XOS, and others). A OnePlus on the ColorOS base
  is shown as "OxygenOS / ColorOS" (`rom` stays `coloros`).
- `getCandidates()` / `queryCandidates()` with ROM, SDK and region filters, related purposes, de-duplication and
  Play-restricted candidates skipped unless enabled.
- Per-maker manual steps in our own words, a "worst first" ranking and links (`guidance.json`).
- JSON Schema 2020-12 for the dataset and guidance, zero-dependency validation, and an update gate
  (`isAcceptableUpdate`) for signed remote refreshes.
- Tools: dataset build with citation checks (`build:data`, `check:data`), signed bundle (`bundle:sign`), and a
  read-only adb verification script (`verify:device`) that proposes `verified` records for human review. It acts
  only on the `--package` app and refuses packages matched by `--deny-package <glob>` / `PUSH_DOCTOR_VERIFY_DENY`.

### Fixed (compared with lists copied across the ecosystem)

- `fuelga498` / `fuelgaurd` → `fuelgaue`, `oppoguardelfr` → `oppoguardelf`, the Meizu `SHOW_APPSEC` action used as
  a class name, and Honor `com.huawei` vs `com.hihonor` package names.

### Notes

- `verified` records for Samsung One UI 5.1 (SDK 33) from a Galaxy A22 run: 21 screens opened, 7 not found, 1 wrong page.
  Other makers have no records yet: a record is only added after a real device opened the screen.

[Unreleased]: https://github.com/farisbasha/react-native-push-doctor/compare/android-oem-settings@0.1.0...HEAD
[0.1.0]: https://github.com/farisbasha/react-native-push-doctor/releases/tag/android-oem-settings@0.1.0
