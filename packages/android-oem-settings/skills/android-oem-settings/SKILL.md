---
name: android-oem-settings
description: Open the right Android OEM settings screen (autostart, battery optimisation, power manager, background activity, app launch, sleeping apps, never sleeping apps) on Xiaomi / Redmi / POCO (HyperOS, MIUI), Samsung One UI, OPPO / realme (ColorOS), OnePlus, vivo / iQOO, Huawei, Honor, Asus, Meizu, Tecno / Infinix and others, using the sourced android-oem-settings dataset. Use when background work or push notifications stop on a specific Android brand, when asked for an "autostart intent", "battery optimization settings intent", "power manager intent", "dontkillmyapp", "react-native-autostart alternative", ActivityNotFoundException or SecurityException when opening com.miui.securitycenter / com.coloros / com.oplus.battery / com.huawei.systemmanager screens, or when adding or verifying OEM intents in this dataset.
---

# android-oem-settings

Data + helpers, any JS runtime. In a React Native app, prefer `react-native-push-doctor`'s `openSettings()` /
`fix()`, which run these candidates natively and report what opened.

## Pick intents for a device

```ts
import { getCandidates, getManualSteps, detectRom, ROM_PROPERTY_KEYS } from 'android-oem-settings';

const rom = detectRom({ brand, manufacturer }, getpropValues); // read the keys in ROM_PROPERTY_KEYS
const hits = getCandidates({
  manufacturer, brand, rom: rom.rom, romVersion: rom.romVersion, sdkInt,
  purpose: 'autostart', packageName, withFinalFallbacks: true,
});
// try hits[i].intent in order; catch ActivityNotFoundException / SecurityException -> next
const help = getManualSteps(hits[0]?.makerKey ?? null, 'autostart', appName);
```

- Worth asking for on aggressive makers (`dataset.makers[k].aggressiveness >= 3`): `autostart`, `battery`,
  `background-activity`, `sleeping-apps` (Samsung), `app-launch` (Huawei / Honor). Also show the
  `lock-in-recents` manual steps.
- Restricted candidates (the battery exemption dialog) need `enabledFlags: ['batteryExemptionRequest']`. Leave them
  off unless the app qualifies under Google Play policy.
- Android 11+: declare `<queries>` for the packages you launch (`referencedPackages()` lists them).

## Add or fix a candidate (contributors)

1. Edit `dataset-src/makers.mjs`, newest ROM first.
2. Cite: `src('REFKEY', 'exact text in that file')`; register new files with a commit SHA in `dataset-src/refs.mjs`.
3. `npm run build:data && npm run check:data && npm test`.
4. Never touch `verified` by hand. Device records come only from `scripts/verify-on-device.mjs --apply` after a
   human review.

## Verify on a device (only on a device you were given)

```sh
node scripts/verify-on-device.mjs --package <test app id> --dry-run --maker <key>
node scripts/verify-on-device.mjs --package <test app id> --by <github name>
# review verify-results/*.json ("review": "wrong-page" / "skip"), then
node scripts/verify-on-device.mjs --apply verify-results/<file>.json
```
