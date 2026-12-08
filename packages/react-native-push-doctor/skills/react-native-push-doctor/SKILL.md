---
name: react-native-push-doctor
description: Add react-native-push-doctor to a React Native or Expo app to find and fix why push notifications do not arrive on a user's phone. Use when wiring diagnose(), fix(), useDiagnosis(), the NotificationHealthScreen UI, the Expo config plugin (batteryExemptionRequest, fullScreenIntent, exactAlarm, fcmPriorityReceiver, bootReceiver), FCM priority recording (recordRemoteMessage, recordExpoNotification), attest(), custom probes, dataset refresh or telemetry; or when the user mentions push notifications not working on Xiaomi, Redmi, POCO, HyperOS, MIUI, Samsung, OPPO, realme, OnePlus, vivo, Huawei or Honor, notifications only arriving when the app is open, autostart, battery optimization, sleeping apps, or an in-app "notification health" / troubleshooting screen.
---

# react-native-push-doctor

Runtime library (TurboModule, New Architecture, RN 0.76+, Expo SDK 52+) that reads every setting that can stop
push notifications on the device, ranks them for the app's profile, and opens the right screen to fix each one.
It does not display notifications; keep the app's notification library.

## 1. Install

- Expo: `npx expo install react-native-push-doctor`, add `"react-native-push-doctor"` to `expo.plugins` in
  app.json / app.config, then rebuild the development build. It does not run in Expo Go.
- Bare: `npm install react-native-push-doctor`, then `cd ios && pod install`, then rebuild.
- Optional: `npm install react-native-svg` for the UI's ring and icons.

## 2. Pick the profile and channels

Ask or infer what the app does: `chat`, `calling`, `alarm`, `delivery-orders`, `reminders`, `marketing`. Find the
app's real Android channel ids (search for `createChannel`, `createNotificationChannel`, `setNotificationChannelAsync`,
`android_channel_id`). Never invent channel ids.

## 3a. Drop-in screen (fastest)

```tsx
import { NotificationHealthScreen } from 'react-native-push-doctor/ui';

export function NotificationHealth() {
  return <NotificationHealthScreen appName="<App name>" profile="chat" channels={['messages']} />;
}
```

Inside a navigator with its own header: `showHeader={false}`. Brand colour: `accent="#..."`.

## 3b. Headless

```ts
import { diagnose, fix, attest } from 'react-native-push-doctor';

const report = await diagnose({ profile: 'chat', channels: ['messages'] });
const todo = report.items.filter((i) => i.status === 'problem' || i.status === 'unknown');
// render item.title, item.detail, item.fix?.label; on tap:
const result = await fix(todo[0]); // result.opened?.kind: 'oem' | 'aosp' | 'generic' ...; result.stateChanged
// unreadable OEM switches (oem.autostart, oem.sleeping-apps): ask the user, then
await attest(todo[0], true);
```

React: `const { report, loading, fix, fixing, attest } = useDiagnosis({ profile: 'chat' })`.

## 4. FCM priority downgrades (late pushes)

```ts
import messaging from '@react-native-firebase/messaging';
import { recordRemoteMessage } from 'react-native-push-doctor';
messaging().onMessage(recordRemoteMessage);
messaging().setBackgroundMessageHandler(async (m) => { recordRemoteMessage(m); });
// expo-notifications: Notifications.addNotificationReceivedListener(recordExpoNotification)
```

Or plugin option `fcmPriorityReceiver: true`. Item: `fcm.priority.downgraded`.

## 5. Restricted options: ask first

`batteryExemptionRequest`, `fullScreenIntent`, `exactAlarm: "use"` add Play-restricted permissions. Turn one on only
if the app qualifies (battery: core function breaks under Doze and cannot use FCM high priority; full-screen:
calling or alarm app; USE_EXACT_ALARM: alarm clock / timer / calendar). Otherwise leave them off; `fix()` then opens
the settings list instead.

## 6. Tests and CI

- Jest: `jest.mock('react-native-push-doctor', () => require('react-native-push-doctor/mock'))`.
- CI: `npx react-native-push-doctor --profile chat -f github` (or `--sarif -o push-doctor.sarif`).

## Never

- Treat `unknown` as `ok`, or claim an OEM switch is on without the user's answer.
- Add `react-native-push-doctor-miui` without telling the developer it uses non-SDK interfaces.
- Promise that a setting can be changed programmatically: only the user can change it.
