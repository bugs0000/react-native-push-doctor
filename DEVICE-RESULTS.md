# Device results: Samsung Galaxy A22 (SM-A226B)

Tested on 8 Dec 2026, on Android 13 (API 33) with One UI 5.1.0. The phone was connected over USB.
The example app was `com.pushdoctor.example`, a debug build with the JS bundle embedded.
Every run was driven through the example's automation deep link (`example/scripts/pd-run.mjs`).

## diagnose()

| Check | State set with adb | Expected | Result |
|---|---|---|---|
| Baseline, `chat` profile | fresh install | permission-denied **critical**, battery.optimized, hibernation.eligible problems; oem.* unknown | pass (score 36, 3 problems, 4 unknown; device = samsung SM-A226B One UI 5.1.0 sdk 33) |
| Notification permission granted | `pm grant POST_NOTIFICATIONS` | permission-denied ok, blocked ok | pass |
| Battery Restricted | appops `RUN_ANY_IN_BACKGROUND ignore` | battery.restricted problem (high), optimized not_applicable | pass |
| Battery Unrestricted | `deviceidle whitelist +pkg` | restricted ok, optimized ok | pass |
| Battery Optimized | default | battery.optimized problem | pass |
| Standby bucket rare / restricted | `am set-standby-bucket` | standby.bucket problem, bucket 40 / 45 | pass (both) |
| Hibernation off | appops `AUTO_REVOKE_PERMISSIONS_IF_UNUSED ignore` | hibernation.eligible ok | pass |
| Low-importance channel | `channels=messages:alerts,quiet:alerts` | low-importance#quiet problem, #messages ok | pass |
| Missing channel | `channels=ghost` | channel.missing#ghost problem | pass |
| Process kill history | 3 force-stops | process.killed problem, `user_requested` counted | pass (`user_requested: 5`) |
| Exact alarms (all-flags APK) | appops `SCHEDULE_EXACT_ALARM deny` | exact-alarm.denied problem (ok by default on 13) | pass |
| Full-screen intent (all-flags APK) | API 33 | not_applicable (API < 34) | pass |
| Data Saver | default | ok | **found a bug**: `unknown`, because `getRestrictBackgroundStatus()` needs `ACCESS_NETWORK_STATE`. Fixed (the library now declares this normal permission) and re-checked on the next build. |

## fix()

| Item | Screen that opened | Fallbacks tried first | Result |
|---|---|---|---|
| battery.optimized (default APK) | `aosp.battery-usage-detail.view-advanced` (the app's Unrestricted / Optimised / Restricted page) | restricted request **skipped** (flag off) | pass |
| battery.optimized (all-flags APK) | `aosp.battery-optimization.request` system dialog → Allow | none | pass, `stateChanged: true` |
| oem.autostart | `aosp.app-details.package` | `samsung.autostart.sm-cn-auto-run` and `samsung.autostart.memorymanager-ram` not-found (global ROM) | pass, `stateChanged: unknown` |
| oem.sleeping-apps | `samsung.sleeping-apps.checkable-app-list` | none | pass |
| oem.battery | `samsung.battery.lool-battery-activity` | none | pass |
| hibernation.eligible | `aosp.unused-app-restrictions.auto-revoke` | none | pass |
| permission dialog, Allow after 7 s | permission dialog | none | pass: no early result while the dialog was open; `stateChanged: true` |
| permission dialog, Don't allow | permission dialog | none | pass: `error: "denied"` |
| permission dialog, Don't allow a second time | app notification settings (`aosp.notifications.app`) | permission **skipped**, `error: "blocked"` | pass |
| fix-all | one screen per open problem, 6 items | as above | pass (26.6 s) |

Note: on Samsung, some Settings pages open in the Settings app's own task. If the Settings task already has history,
pressing BACK there returns to an earlier Settings page instead of your app. `fix()` still resolves as soon as your app comes
back to the foreground (the user switches back), and the result is re-checked then.

## MIUI add-on on Samsung

The `rom` result is `not_xiaomi` and the probe adds no items. Every MIUI screen is not-found, so the app's details page opens instead.
The run made no hidden-API access log lines. Pass.

## android-oem-settings: Samsung + AOSP screens opened for real

`scripts/verify-on-device.mjs` was run with `--maker samsung --include-aosp --include-restricted`: 32 candidates, each reviewed by hand.

- **Opened:** 21 candidates landed on the right page, including `samsung.battery.lool-battery-activity`, `samsung.battery.action-battery`,
  `samsung.sleeping-apps.checkable-app-list` and the AOSP battery, notification, alarm, Do Not Disturb, Data Saver and app pages.
- **Not found on this global ROM:** the China-ROM and legacy Samsung paths, and `aosp.full-screen-intent.manage` (API 34 only).
- **Wrong page:** `aosp.dnd.policy-access-detail` lands on the general Do Not Disturb page.
- **Skipped:** `aosp.channel-notifications.channel`, because a shell launch cannot pass the channel id. The in-app `fix()` opens it.

The records are in `packages/android-oem-settings/dataset-src/verified.json`.
