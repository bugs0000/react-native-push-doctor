---
name: debug-push-notifications
description: Systematic workflow to debug React Native / Expo push notifications that are not received, arrive late, or only arrive when the app is open, on Android (FCM) and iOS (APNs). Use when the user says push notifications not working, notifications not received when app is killed / closed / swiped away / in background, FCM not delivered on Xiaomi / Samsung / OPPO / vivo / Huawei / OnePlus, FCM high priority message downgraded, notifications delayed, Android 13 notification permission, notification channel blocked, iOS notifications not showing, silent push / content-available not waking the app, or apns-priority / apns-push-type errors.
---

# Debug push notifications (React Native / Expo)

Work from the server to the screen. Stop at the first broken layer.

## 1. Did the push leave the server correctly?

Save the exact payload (FCM v1 / Admin SDK / APNs / Expo push) to a file and lint it:

```sh
npx react-native-push-doctor lint-payload message.json
```

Typical findings: non-string FCM `data` values, reserved keys (`from`, `message_type`, `google.*`, `gcm.*`), more
than 4096 bytes, legacy FCM API payloads, high-priority data-only messages, `content-available` with
`apns-priority: 10` (must be 5), wrong `apns-push-type`.

## 2. Is the project set up for push?

```sh
npx react-native-push-doctor --profile <chat|calling|alarm|delivery-orders|reminders|marketing>
```

It checks `POST_NOTIFICATIONS`, default FCM channel and icon, `google-services.json` / `GoogleService-Info.plist`,
`aps-environment`, the `remote-notification` background mode, foreground service types, and target SDK.

## 3. What is wrong on this user's phone?

Add `react-native-push-doctor` (see the `react-native-push-doctor` skill) and run `diagnose()` on the affected
device, or ship `NotificationHealthScreen` so users can self-diagnose and share a report.

Read the report in this order:

1. `android.notifications.*`, `ios.notifications.*`: permission and app switch.
2. `android.channel.*` with the app's real channel ids: blocked, missing, or below `IMPORTANCE_HIGH`.
3. `android.battery.restricted`, `android.standby.bucket` (RESTRICTED / RARE), `android.data-saver.restricted`.
4. `oem.*` on Xiaomi / OPPO / vivo / Huawei / Honor / Samsung: autostart, background activity, app launch, sleeping
   apps. These are `unknown` by design (no public API): `fix()` opens the screen, `attest()` records the answer. For
   a real Xiaomi read, the opt-in `react-native-push-doctor-miui` probe.
5. `fcm.priority.downgraded`: FCM delivered high-priority messages as normal because they did not show a
   notification. Fix on the server: use high priority only for messages that display a notification.
6. `android.process.killed`: OEM or user force-stops in the last 7 days.
7. iOS: `ios.focus.active`, `ios.scheduled-summary.enabled`, `ios.notifications.provisional`,
   `ios.background-refresh.disabled` and `ios.low-power-mode.on` (silent pushes), `apns.registration.missing`.

## 4. Fix, then verify

`await fix(item)` opens the right screen and re-checks when the user returns (`result.stateChanged`). Send a test
push again after each fix.

## Do not

- Ask for `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` unless the app qualifies under Google Play policy.
- Tell users a setting is fine when the report says `unknown`.
- Blame the OEM before checking steps 1 and 2.
