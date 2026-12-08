---
name: react-native-push-doctor-miui
description: Check or open the Xiaomi MIUI / HyperOS Autostart permission in a React Native app (Android, New Architecture) with react-native-push-doctor-miui. Use when push notifications or background work fail on Xiaomi, Redmi or POCO phones, or when asked to "check autostart permission xiaomi programmatically", "is autostart enabled MIUI", "HyperOS autostart status", "AutoStartManagementActivity", "open Xiaomi autostart settings", or about MIUI battery saver "No restrictions".
---

# Xiaomi autostart with react-native-push-doctor-miui

1. Tell the developer first: it reads a setting with **no public Android API**, through non-SDK interfaces. Play /
   StrictMode may flag them and a MIUI / HyperOS update can break them (it then returns `unknown`, never crashes).
   If they do not accept that, use `react-native-push-doctor`'s `oem.autostart` item + `attest()` instead.
2. Install: `npm i react-native-push-doctor-miui`. RN 0.76+ with the New Architecture. Expo: development build.
3. Read the state:
   ```ts
   import { getMiuiAutostartState, openMiuiAutostartSettings } from 'react-native-push-doctor-miui';
   const s = await getMiuiAutostartState(); // { status: 'enabled' | 'disabled' | 'unknown' | 'not_applicable', ... }
   if (s.status === 'disabled' || s.status === 'unknown') await openMiuiAutostartSettings();
   ```
4. With react-native-push-doctor: `diagnose({ probes: [miuiProbe()] })`. A definitive read replaces `oem.autostart`;
   `fix()` re-checks after the user returns.
5. Treat `unknown` as "ask the user", never as true. Use `crossCheck: true` if a wrong `enabled` would hurt.
6. Keep `allowHiddenApiBypass` off unless the developer adds LSPosed's HiddenApiBypass themselves and accepts the
   Play risk. Never suggest `addHiddenApiExemptions`.
7. Do not promise it works on HyperOS; it is not device-verified there yet.
