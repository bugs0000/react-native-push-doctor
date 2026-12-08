## What and why

<!-- One topic per PR. Link the issue: Fixes #123 -->

## Package(s)

- [ ] react-native-push-doctor
- [ ] android-oem-settings (code)
- [ ] android-oem-settings (dataset: candidates, sources or verified records)
- [ ] react-native-push-doctor-miui
- [ ] docs / CI only

## Checklist

- [ ] `npm run lint && npm run typecheck && npm test` pass
- [ ] Tests added or updated for behaviour changes
- [ ] Every new check, rule or dataset entry cites a primary source URL
- [ ] No guessed `ok`: unreadable values are `unknown`
- [ ] No new Play-restricted permission in a library manifest (opt-in flags only)
- [ ] Contract / schema changes are additive and logged in `CONTRACT.md`
- [ ] Changelog line under `## [Unreleased]` in each changed package
- [ ] Docs: edited the root `README.md` / `skills/` (not the generated copies) and ran `node docs/scripts/sync-readme.mjs`
- [ ] Dataset: `npm run build:data && npm run check:data` in `packages/android-oem-settings`; `verified` records only from `verify-on-device.mjs --apply`

## Device testing (if native or dataset)

<!-- Device, ROM + version, Android API level, what you saw. -->
