# AGENTS.md: react-native-push-doctor monorepo

For AI coding agents working **in this repository**, or helping a developer adopt one of its packages.

## Which package?

| Need | Package |
|---|---|
| Find and fix why push notifications don't arrive, in a React Native / Expo app | `react-native-push-doctor` ([AGENTS.md](./packages/react-native-push-doctor/AGENTS.md) has the full "user says X → do Y" table) |
| The list of Android OEM settings intents (autostart, battery, sleeping apps…), in any JS runtime | `android-oem-settings` ([AGENTS.md](./packages/android-oem-settings/AGENTS.md)) |
| Read the Xiaomi MIUI / HyperOS autostart switch (opt-in, non-SDK) | `react-native-push-doctor-miui` ([AGENTS.md](./packages/react-native-push-doctor-miui/AGENTS.md)) |
| Lint Google Play policy permissions / push payloads in CI | `npx react-native-push-doctor` (CLI inside `react-native-push-doctor`) |
| Replace `react-native-background-timer` | Not here: [`react-native-bg-timer-plus`](https://github.com/farisbasha/react-native-bg-timer-plus) |

## Quick decision tree

- "Notifications not received on Xiaomi / Samsung / OPPO / vivo / Huawei…" → `react-native-push-doctor`:
  `NotificationHealthScreen` or `diagnose()` + `fix()`.
- "Is autostart enabled on Xiaomi?" → `react-native-push-doctor-miui` `getMiuiAutostartState()`; `unknown` = ask the user.
- "FCM high priority downgraded / pushes arrive late" → `recordRemoteMessage` / `recordExpoNotification`, item `fcm.priority.downgraded`.
- "Play rejected USE_FULL_SCREEN_INTENT / USE_EXACT_ALARM / REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" → `npx react-native-push-doctor`.
- "Autostart intent for brand X" (native, backend, Flutter) → `android-oem-settings` `getCandidates()`.

## Repository layout

```
packages/react-native-push-doctor/       runtime (src/), UI (src/ui), config plugin (plugin/), CLI (cli/), native (android/, ios/)
packages/android-oem-settings/           dataset sources (dataset-src/), generated data (data/), schema/, scripts/
packages/react-native-push-doctor-miui/  probe (src/), Kotlin (android/)
example/                                 example app (RN, New Architecture)
design/                                  UI screenshots used by the README
docs/scripts/sync-readme.mjs             generates the npm README and llms-full.txt files
skills/                                  Claude Code skills (synced into the packages)
CONTRACT.md                              frozen shared types; additive changes only
```

## Commands (run from the repo root)

```sh
npm ci
npm run build          # android-oem-settings first, then the others
npm run typecheck
npm run lint
npm test
npm run validate:dataset
node docs/scripts/sync-readme.mjs --check   # docs in sync (run without --check to regenerate)
```

## Rules

1. Never report a guessed `ok`; unreadable is `unknown`.
2. Every rule, item and dataset entry cites a primary URL.
3. Contract and dataset schema changes are additive only (log them in CONTRACT.md).
4. Never add a Play-restricted permission to a library manifest; restricted features are opt-in config-plugin flags.
5. **Never** add `verified` records to the dataset by hand. Only `scripts/verify-on-device.mjs --apply` after a real
   device run that a human reviewed.
6. Never commit private keys. Signing keys are read from environment paths outside the repo.
7. Edit the repo-root `README.md`, not `packages/react-native-push-doctor/README.md` (generated). Edit skills in the
   root `skills/` folder (copied into the packages by the sync script).
8. GPL / AGPL / unlicensed sources: facts only, never code. Apache-2.0 adaptations get a `NOTICE` entry.
