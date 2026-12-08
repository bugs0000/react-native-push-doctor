# Contributing to android-oem-settings

Thank you! The most valuable contribution is a **real-device verification record**. The second most valuable is a **new sourced candidate**.

## Ground rules

1. **`verified` only means a real device opened the screen.** Not an emulator, not "it is in library X", not a blog post. Each record names the device, ROM, ROM version, SDK level, date and who ran it.
2. **Every candidate needs at least one source**: a pinned permalink to a file in a public repo, an OEM doc, a dontkillmyapp.com page or developer.android.com.
3. **Facts, not code.** Intent names and component names are facts. Do not paste code from copyleft (GPL/AGPL) or unlicensed repos. For Apache-2.0 sources, record the fact and add the project to `NOTICE` if you adapt logic.
4. **Use your own words** for guidance text. Text taken from dontkillmyapp.com is CC BY 4.0: keep the attribution and the link.
5. Edit `dataset-src/`, never `data/` by hand. `data/` is generated.

## Adding verified records (device run)

You need `adb`, one phone with USB debugging on, and any app installed on it whose package name you can use for `{package}` (a test app of your own is best).

```sh
# 1. See what would run, without touching a device
node scripts/verify-on-device.mjs --package com.your.testapp --maker xiaomi --dry-run

# 2. Run it (one maker; the maker is auto-detected from getprop when --maker is omitted)
node scripts/verify-on-device.mjs --package com.your.testapp --by "your-github-name"
#    options: --serial <id>  --purpose autostart  --ids a,b  --include-aosp
#             --include-restricted  --matching-only  --settle-ms 2000
#             --deny-package 'com.yourcompany.*'   (repeatable; or env PUSH_DOCTOR_VERIFY_DENY=a*,b*)
```

The tool only ever acts on the `--package` app: an intent that names another app package is skipped.
On a shared phone, list the other apps' ids with `--deny-package` so a typo in `--package` cannot touch them.

For each candidate the script only does four things:

1. `cmd package resolve-activity`, as a hint.
2. `am start -W`.
3. Reads the focused window.
4. Presses HOME.

It never taps, never changes a setting and never installs anything. It writes `verify-results/<serial>-<date>.json` (gitignored). For each attempt you get the outcome (`launched`, `launched-other`, `security-exception`, `not-found`, `skipped`, `error`) and a **proposed** result:

- `opened`: `am` succeeded and the target package has focus.
- `failed`: `SecurityException` or the activity does not exist.
- none: inconclusive, for example a bundle extra `am` cannot pass, or the launcher came back. No record is written for these.

**Review the file.** Look at the phone while the run is going.

- If a screen opened but is not the promised one (for example Samsung "Sleeping apps" instead of "Never sleeping apps"), set `"review": "wrong-page"` on that attempt.
- Use `"review": "skip"` to drop an attempt.
- Use `"review": "opened"` / `"failed"` to overrule the proposal. This only works where the attempt has a record.

Then:

```sh
node scripts/verify-on-device.mjs --apply verify-results/<file>.json
npm test
```

`--apply` merges the records into `dataset-src/verified.json` (duplicates are dropped) and rebuilds `data/dataset.json`. Open a PR with `dataset-src/verified.json` and the regenerated `data/`. Do **not** attach the raw results file if it contains anything private.

Caveat: `am start` runs as the shell user, not as an app. A screen guarded by a signature permission can open from adb and still throw `SecurityException` for a normal app, and the other way round. Every record notes this. If you test from inside an app instead (for example the react-native-push-doctor example app), say so in the record's `note`.

## Adding a candidate

1. Find the maker in `dataset-src/makers.mjs` and add a `cand({...})` in try order. Put the newest ROM first.
2. Cite it: `src('<REF KEY>', '<exact text from that file>', 'optional note')`. Add the file to `dataset-src/refs.mjs` (repo, **commit SHA**, path, licence) if it is new. Clone it read-only into `REFS_DIR` (default `../../../refs`). For single files, put a copy in `EXT_DIR` (default `../../../.ext-refs`).
3. Run `npm run build:data`. The build fails if the quoted text is not in the file at that commit. The citation then gets a `#L<line>` permalink and an entry in `dataset-src/source-lines.lock.json`.
4. Run `npm run check:data && npm test`.

Ids follow `<maker>.<purpose>.<short-name>` and never change once published. Apps log them as telemetry.

## Release

Bump `dataset-src/version.mjs`:

- patch: records or sources only
- minor: new candidates or makers
- major: a breaking data change

Then rebuild, run the tests and the signed bundle (maintainers only, `npm run bundle:sign`).
