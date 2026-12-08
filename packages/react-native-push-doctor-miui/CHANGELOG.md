# Changelog

All notable changes to `react-native-push-doctor-miui` are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-08

First public release.

### Added

- `getMiuiAutostartState()`: reads the Xiaomi MIUI / HyperOS Autostart state through up to three scoped rungs
  (`appops`, `appOpsUtils`, opt-in `hiddenApiBypassScoped`), returning `enabled` / `disabled` / `unknown` /
  `not_applicable` with every attempt and its evidence. Only a raw `0` is `enabled` and only `1` is `disabled`.
- `crossCheck` option (all rungs must agree) and `methods` to pick or reorder rungs.
- `getMiuiRomInfo()` (HyperOS / MIUI, version, region, MIUI optimisation), `getMiuiBatterySaverState()`.
- `openMiuiAutostartSettings()`, `openMiuiBatterySaverSettings()`, `openMiuiSettings(target, { candidates })`.
- `miuiProbe()` / `registerMiuiProbe()` for `react-native-push-doctor`'s `diagnose()`.

### Security

- Never calls `HiddenApiBypass.addHiddenApiExemptions` / `setHiddenApiExemptions` and never changes the
  process-wide hidden-API policy (enforced by tests). No reflection on non-Xiaomi devices.

[Unreleased]: https://github.com/farisbasha/react-native-push-doctor/compare/react-native-push-doctor-miui@0.1.0...HEAD
[0.1.0]: https://github.com/farisbasha/react-native-push-doctor/releases/tag/react-native-push-doctor-miui@0.1.0
