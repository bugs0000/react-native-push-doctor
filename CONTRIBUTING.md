# Contributing to react-native-push-doctor

Thank you for helping. This repo holds three packages:

| Folder | npm package |
|---|---|
| `packages/react-native-push-doctor` | `react-native-push-doctor` (runtime, UI, config plugin, CLI) |
| `packages/android-oem-settings` | `android-oem-settings` (dataset + helpers) |
| `packages/react-native-push-doctor-miui` | `react-native-push-doctor-miui` (opt-in MIUI / HyperOS probe) |
| `example/` | Example app (React Native, New Architecture) |

The two most useful contributions:

1. **A verified OEM record**: you opened a maker settings screen on a real phone and it was (or was not) the right page.
2. **A sourced new screen** for a maker, ROM version or region the dataset does not cover yet.

## Set up

```sh
nvm use            # Node version from .nvmrc
npm ci             # installs every workspace
npm run build      # android-oem-settings must be built before the packages that import it
npm run typecheck
npm run lint
npm test
npm run validate:dataset
```

Example app: `cd example && npx react-native run-android` (or `run-ios` after `cd ios && pod install`).

## Rules for code

- **Never report a guessed `ok`.** A value that cannot be read is `unknown` (or `not_applicable`).
- **Every item, rule and dataset entry cites a primary source** (developer.android.com, developer.apple.com,
  firebase.google.com, support.google.com, an OEM doc, or a pinned permalink). Put the URL next to the code.
- **Native code stays thin.** Kotlin and Objective-C++ return raw values; rules live in TypeScript with unit tests.
- **The contract is additive only.** `packages/react-native-push-doctor/src/contract.ts` and the dataset schema
  never rename, remove or re-type a field. Log additions in [CONTRACT.md](./CONTRACT.md).
- **Nothing Play-restricted by default.** A new capability that needs a restricted permission must be an opt-in
  config-plugin flag with a build warning.
- **Licences.** Do not paste code from GPL / AGPL or unlicensed projects (facts such as intent and class names are
  fine). Apache-2.0 adaptations need a `NOTICE` entry. OEM data is CC BY 4.0.
- Add tests for every behaviour change. Keep public types documented with TSDoc.

## Docs

The repo-root `README.md` is the source of the npm README of `react-native-push-doctor` and of every
`llms-full.txt`. After you edit any README, `AGENTS.md` or `CHANGELOG.md`, run:

```sh
node docs/scripts/sync-readme.mjs
```

CI fails when the generated files are stale (`--check`).

## Add a verified OEM record

"Verified" means **a real device opened that exact screen**. Not an emulator, not "library X lists it", not a blog
post. There are two ways to contribute one.

### Without adb: open an OEM screen report

Use the [OEM screen report form](https://github.com/farisbasha/react-native-push-doctor/issues/new?template=oem-screen.yml).
It asks for the fields of a dataset `verified[]` record (plus the candidate id and how the screen was opened):

| Form field | Record field | Example |
|---|---|---|
| Device (marketing name) | `device` | Redmi Note 13 |
| Model (`Build.MODEL`) | `model` | 23129RAA4G |
| ROM | `rom` | `hyperos` |
| ROM version | `romVersion` | `2.0.12` |
| Android API level | `sdk` | `35` |
| Date tested | `date` | `2026-12-08` |
| Your GitHub name (taken from the issue author) | `by` | `octocat` |
| Result | `result` | `opened` / `failed` / `wrong-page` |
| Page title shown | `page` | "Autostart" |
| Notes | `note` | "Opened from the example app, not adb" |

The easiest way to collect them: run the example app (or your app with `react-native-push-doctor`), tap a fix,
and paste `report.device` and `result.attempts` from the developer view.

### With adb: run the verification script

```sh
cd packages/android-oem-settings
node scripts/verify-on-device.mjs --package com.your.testapp --maker xiaomi --dry-run   # see what would run
node scripts/verify-on-device.mjs --package com.your.testapp --by "your-github-name"    # run it
# review verify-results/*.json (set "review": "wrong-page" / "skip" where needed), then:
node scripts/verify-on-device.mjs --apply verify-results/<file>.json
npm test
```

The script only resolves, starts each activity, reads the focused window and presses HOME. It never taps, never
changes a setting and never installs anything. Open a PR with `dataset-src/verified.json` and the regenerated
`data/`. Full details: [packages/android-oem-settings/CONTRIBUTING.md](./packages/android-oem-settings/CONTRIBUTING.md).

## Add a new screen (candidate)

1. Add a `cand({...})` in `packages/android-oem-settings/dataset-src/makers.mjs`, newest ROM first.
2. Cite it with `src('<REF KEY>', '<exact text from that file>')`; register new reference files with a commit SHA
   in `dataset-src/refs.mjs`.
3. `npm run build:data && npm run check:data && npm test` in `packages/android-oem-settings`.

Candidate ids (`<maker>.<purpose>.<name>`) are permanent; apps log them.

## Pull requests

- One topic per PR. Fill in the PR template checklist.
- Add a line under `## [Unreleased]` in the changelog of each package you change.
- CI must pass: lint, typecheck, tests, docs sync, Android library build, iOS example build.

## Releases

Maintainers only. Releases are published by the `Release` GitHub workflow with npm provenance; see the release
section of the workflow file.

By contributing you agree that your code is licensed under MIT and your dataset contributions under CC BY 4.0.
Please follow the [Code of Conduct](./CODE_OF_CONDUCT.md).
