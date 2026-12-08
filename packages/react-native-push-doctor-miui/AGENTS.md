# AGENTS.md: react-native-push-doctor-miui

Rules for AI agents and contributors working on this package.

## Invariants (tests enforce them)
1. Never add a process-wide hidden-API exemption: no `addHiddenApiExemptions`, `setHiddenApiExemptions`, `clearHiddenApiExemptions`, `VMRuntime`. `src/__tests__/safety.test.ts` fails if you do.
2. Never add `org.lsposed.hiddenapibypass` (or any bypass) as a dependency. The scoped rung finds it at runtime only if the app added it and passed `allowHiddenApiBypass: true`.
3. Every native method resolves; nothing throws to JS. Catch `Throwable` in Kotlin.
4. Only raw `0` is enabled and only `1` is disabled. Everything else is `unknown`. Never default to `true`.
5. No reflection and no system-property reads on non-Xiaomi hardware (ROM gate in `RomDetector`).
6. Runtime code never imports `react-native-push-doctor` or `android-oem-settings`. Use `import type` only.
7. Kotlin `core/` has no Android or React imports, so it stays JVM-testable.
8. Every API, intent and constant cites a primary URL. Nothing is "verified" unless it was opened on a real device.

## Layout
- `src/api.ts`: standalone API + defensive normalisers
- `src/probe.ts`: `DiagnosisProbe` for core diagnose()
- `src/datasetFix.ts`: fix candidate ids from the dataset (mirror of android-oem-settings select)
- `src/native/NativePushDoctorMiui.ts`: codegen spec
- `android/src/main/java/com/pushdoctor/miui/core/`: probe logic (RomDetector, AutostartProbe, BatterySaverProbe, SettingsCandidates)
- `android/src/main/java/com/pushdoctor/miui/`: thin TurboModule + package + prop reader

## Commands
- `npm test -w react-native-push-doctor-miui` (jest)
- `npm run typecheck -w react-native-push-doctor-miui`
- `npm run test:android-core -w react-native-push-doctor-miui` (JVM build + JUnit; needs JDK 17, uses the example app's Gradle wrapper)
