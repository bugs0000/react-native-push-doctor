# AGENTS.md: android-oem-settings

Rules for AI coding agents working in this package.

## Using the package (in an app)
- Call `getCandidates()` and try the intents **in order**. Catch `ActivityNotFoundException` and `SecurityException` and move on. Never hard-code one component.
- Pass `withFinalFallbacks: true` so the list ends with app details, then Settings.
- Do not enable restricted flags (`batteryExemptionRequest`, ...) unless the app's Play listing qualifies.
- Show `getManualSteps()` text next to the button. Some screens (e.g. Huawei App launch) need a manual toggle anyway.

## Editing the data
- Edit `dataset-src/*.mjs` only, then run `npm run build:data`. `data/` is generated, and `npm run check:data` fails on drift.
- Every candidate needs `src(REF, needle)` with text that exists in the pinned reference file (the build resolves the line). Add new files to `dataset-src/refs.mjs` with a commit SHA.
- **Never add entries to `verified`** by hand or from documentation. Only `scripts/verify-on-device.mjs --apply` writes `dataset-src/verified.json`, after a real device run that a human reviewed.
- Copyleft (GPL/AGPL) and unlicensed repos: facts only (names of actions and classes). Never copy code. Apache-2.0: facts are fine; adapted logic needs a NOTICE entry.
- Ids `<maker>.<purpose>.<name>` are permanent (telemetry). Do not rename them. Add new ones instead.
- Keep the try order: newest ROM / package generation first (`com.oplus.*` → `com.coloros.*` → `com.oppo.*`, `com.hihonor` → `com.huawei`).
- `src/types.ts`, `src/rom.ts`, `src/select.ts`, `src/canonical.ts`, `schema/dataset.schema.json` and `scripts/validate.mjs` / `sign-dataset.mjs` are the **frozen contract** (see [CONTRACT.md](https://github.com/farisbasha/react-native-push-doctor/blob/main/CONTRACT.md)). Changes there are additive only and need a maintainer's review.

## Checks before you finish
```sh
npm run check:data && npm run typecheck && npm test
```

## Never
- Run `verify-on-device.mjs` against a device you were not asked to use.
- Commit a private key. Signing uses `PUSH_DOCTOR_SIGNING_KEY` (a path outside the repo). The fixture key under `src/__tests__/fixtures/` is TEST-ONLY.
