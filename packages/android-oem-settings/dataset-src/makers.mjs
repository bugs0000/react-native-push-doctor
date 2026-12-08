/**
 * Maker entries (authoring form). Rules for this file:
 *  - A candidate goes in ONLY if it was read in a cited file this session.
 *    Remembered names go to leads.mjs instead.
 *  - Order inside one purpose = try order at fix() time. Newest / most
 *    specific first; known-broken or legacy last.
 *  - Version bounds only where a source states them. Doubt is expressed by
 *    order (the runtime is try -> catch -> next), not by guessed bounds.
 *  - Copied typos are fixed and the fix is noted (fuelga498, oppoguardelfr,
 *    Meizu action-as-class, Letv/Asus data URI, HTC leading space, fuelgaurd).
 *  - verified[] stays empty: only a real-device run may fill it.
 */
import {
  DEFAULT,
  act,
  bool,
  cand,
  comp,
  launch,
  page,
  src,
  str,
  strList,
} from './h.mjs';

const DKMA = (v) => `https://dontkillmyapp.com/${v}`;
const dkmaScore = (v, note = 'award score (0-5)') => ({
  name: 'dontkillmyapp.com (CC-BY-4.0)',
  url: DKMA(v),
  retrieved: '2026-12-07',
  note,
});

// ---------------------------------------------------------------------------
// OPLUS (OPPO / realme / OnePlus share ColorOS since 2021). Generated per
// maker so each gets unique ids under its own prefix.
// ---------------------------------------------------------------------------
const OPLUS_SAFE_NOTE =
  'The com.oplus.battery 1.2.5 manifest (Android 15 build) guards this activity with android:permission="oplus.permission.OPLUS_COMPONENT_SAFE". A third-party app may get SecurityException; the runtime must catch it and move on.';

function oplusAutostart(p) {
  return [
    cand({
      id: `${p}.autostart.oplus-battery-startup`,
      purpose: 'autostart',
      intent: comp(
        'com.oplus.battery',
        'com.oplus.startupapp.view.StartupAppListActivity'
      ),
      opensFor: 'list',
      sources: [
        page(
          'ASF_ISSUE_30',
          'Found on a OnePlus Ace with `dumpsys window`; no ROM version given. Not in any 2021-era table.'
        ),
        src(
          'OPLUS_MANIFEST',
          'com.oplus.startupapp.view.StartupAppListActivity',
          'Declared, exported, permission-guarded.'
        ),
        src('XBLOCKER', 'com.oplus.startupapp.view.StartupAppListActivity'),
        src('SHIZAKO', 'com.oplus.startupapp.view.StartupAppListActivity'),
      ],
      knownFailures: [
        {
          error: 'SecurityException',
          note: OPLUS_SAFE_NOTE,
          source: {
            name: 'ColorOS com.oplus.battery manifest dump',
            url: 'https://github.com/pepetercha/confund/blob/5ffdbfbe0ebd986ab9a6b119e818efc2a0c2bb71/manifests/Battery.apk.manifest.txt',
            retrieved: '2026-12-07',
          },
        },
      ],
      notes:
        'Newest ColorOS autostart ("Auto launch") list. ROM range not measured yet.',
    }),
    cand({
      id: `${p}.autostart.oplus-battery-startup-action`,
      purpose: 'autostart',
      intent: act(
        'com.oplus.battery.permission.startup.StartupAppListActivity',
        { categories: [DEFAULT] }
      ),
      opensFor: 'list',
      sources: [
        src(
          'OPLUS_MANIFEST',
          'com.oplus.battery.permission.startup.StartupAppListActivity',
          'Intent-filter action of StartupAppListActivity.'
        ),
        src(
          'XBLOCKER',
          'com.oplus.battery.permission.startup.StartupAppListActivity',
          'XBlocker also calls setPackage("com.oplus.battery"); the schema has no package field for actions, and the action is unique to that package.'
        ),
      ],
      knownFailures: [{ error: 'SecurityException', note: OPLUS_SAFE_NOTE }],
      notes: 'Same screen as the component form; survives a class rename.',
    }),
    cand({
      id: `${p}.autostart.oplus-safecenter-startup`,
      purpose: 'autostart',
      intent: comp(
        'com.oplus.safecenter',
        'com.oplus.safecenter.startupapp.StartupAppListActivity'
      ),
      opensFor: 'list',
      sources: [
        src(
          'XBLOCKER',
          'com.oplus.safecenter.startupapp.StartupAppListActivity'
        ),
      ],
      notes:
        'com.oplus.safecenter is the OPLUS-era rename of com.coloros.safecenter (XXPermissions lists both packages).',
    }),
    cand({
      id: `${p}.autostart.coloros-safecenter-permission-startup`,
      purpose: 'autostart',
      intent: comp(
        'com.coloros.safecenter',
        'com.coloros.safecenter.permission.startup.StartupAppListActivity'
      ),
      opensFor: 'list',
      sources: [
        src(
          'AS',
          'com.coloros.safecenter.permission.startup.StartupAppListActivity'
        ),
        src(
          'DBO_Oppo',
          'com.coloros.safecenter.permission.startup.StartupAppListActivity'
        ),
        src(
          'ASF',
          'com.coloros.safecenter.permission.startup.StartupAppListActivity'
        ),
        src(
          'THREEMA',
          'com.coloros.safecenter.permission.startup.StartupAppListActivity'
        ),
      ],
      notes: 'Older ColorOS. AutoStarter marks OPPO "[Untested]".',
    }),
    cand({
      id: `${p}.autostart.coloros-safecenter-startupapp`,
      purpose: 'autostart',
      intent: comp(
        'com.coloros.safecenter',
        'com.coloros.safecenter.startupapp.StartupAppListActivity'
      ),
      opensFor: 'list',
      sources: [
        src('AS', 'com.coloros.safecenter.startupapp.StartupAppListActivity'),
        src(
          'DBO_Oppo',
          'com.coloros.safecenter.startupapp.StartupAppListActivity'
        ),
        src(
          'XBLOCKER',
          'com.coloros.safecenter.startupapp.StartupAppListActivity'
        ),
        src(
          'SHIZAKO',
          'com.coloros.safecenter.startupapp.StartupAppListActivity'
        ),
      ],
    }),
    cand({
      id: `${p}.autostart.oppo-safe-startup`,
      purpose: 'autostart',
      intent: comp(
        'com.oppo.safe',
        'com.oppo.safe.permission.startup.StartupAppListActivity'
      ),
      opensFor: 'list',
      sources: [
        src('AS', 'com.oppo.safe.permission.startup.StartupAppListActivity'),
        src(
          'DBO_Oppo',
          'com.oppo.safe.permission.startup.StartupAppListActivity'
        ),
        src(
          'TRACCAR',
          'com.oppo.safe.permission.startup.StartupAppListActivity'
        ),
      ],
      notes: 'Pre-ColorOS-3 OPPO security app.',
    }),
    cand({
      id: `${p}.autostart.coloros-safe-startup`,
      purpose: 'autostart',
      intent: comp(
        'com.coloros.safe',
        'com.coloros.safe.permission.startup.StartupAppListActivity'
      ),
      opensFor: 'list',
      sources: [
        src(
          'ASF',
          'com.coloros.safe.permission.startup.StartupAppListActivity'
        ),
        src(
          'MPMAN',
          'com.coloros.safe.permission.startup.StartupAppListActivity'
        ),
      ],
      notes:
        'Origin of the com.coloros.safe package name is unclear (study A). Low confidence.',
    }),
    cand({
      id: `${p}.autostart.color-safecenter-permission-startup`,
      purpose: 'autostart',
      intent: comp(
        'com.color.safecenter',
        'com.color.safecenter.permission.startup.StartupAppListActivity'
      ),
      opensFor: 'list',
      sources: [
        src(
          'DBO_Oppo',
          'com.color.safecenter.permission.startup.StartupAppListActivity'
        ),
      ],
      notes: 'Old "com.color.*" naming.',
    }),
    cand({
      id: `${p}.autostart.color-safecenter-startupapp`,
      purpose: 'autostart',
      intent: comp(
        'com.color.safecenter',
        'com.color.safecenter.startupapp.StartupAppListActivity'
      ),
      opensFor: 'list',
      sources: [
        src(
          'DBO_Oppo',
          'com.color.safecenter.startupapp.StartupAppListActivity'
        ),
      ],
    }),
    cand({
      id: `${p}.autostart.coloros-safecenter-fake`,
      purpose: 'autostart',
      intent: comp(
        'com.coloros.safecenter',
        'com.coloros.safecenter.permission.startup.FakeActivity'
      ),
      opensFor: 'list',
      sources: [
        src(
          'ASF',
          'com.coloros.safecenter.permission.startup.FakeActivity'
        ),
        src('MPMAN', 'com.coloros.safecenter.permission.startup.FakeActivity'),
      ],
      notes: 'Trampoline-style class name; purpose not confirmed. Tried late.',
    }),
    cand({
      id: `${p}.autostart.coloros-safe-fake`,
      purpose: 'autostart',
      intent: comp(
        'com.coloros.safe',
        'com.coloros.safe.permission.startup.FakeActivity'
      ),
      opensFor: 'list',
      sources: [src('ASF', 'com.coloros.safe.permission.startup.FakeActivity')],
      notes: 'Single source, unverified origin.',
    }),
  ];
}

function oplusBattery(p) {
  return [
    cand({
      id: `${p}.battery.oplus-power-usage-model`,
      purpose: 'battery',
      intent: comp(
        'com.oplus.battery',
        'com.oplus.powermanager.fuelgaue.PowerUsageModelActivity'
      ),
      opensFor: 'home',
      sources: [
        src(
          'OPLUS_MANIFEST',
          'com.oplus.powermanager.fuelgaue.PowerUsageModelActivity',
          'Exported, guarded by com.oplus.permission.safe.SETTINGS, intent action oplus.intent.action.power_control.'
        ),
      ],
      knownFailures: [
        {
          error: 'SecurityException',
          note: 'Manifest declares android:permission="com.oplus.permission.safe.SETTINGS" (com.oplus.battery 1.2.5, Android 15 build).',
        },
      ],
      notes:
        '"fuelgaue" is the real (odd) package spelling. OPLUS-era move of com.coloros.oppoguardelf.',
    }),
    cand({
      id: `${p}.battery.oplus-power-consumption`,
      purpose: 'battery',
      intent: comp(
        'com.oplus.battery',
        'com.oplus.powermanager.fuelgaue.PowerConsumptionActivity'
      ),
      opensFor: 'home',
      sources: [
        src(
          'OPLUS_MANIFEST',
          'com.oplus.powermanager.fuelgaue.PowerConsumptionActivity',
          'Exported, MAIN + com.oplus.action.powermanager, guarded by oplus.permission.OPLUS_COMPONENT_SAFE.'
        ),
      ],
      knownFailures: [{ error: 'SecurityException', note: OPLUS_SAFE_NOTE }],
    }),
    cand({
      id: `${p}.battery.oplus-power-control`,
      purpose: 'battery',
      intent: comp(
        'com.oplus.battery',
        'com.oplus.powermanager.fuelgaue.PowerControlActivity'
      ),
      opensFor: 'home',
      sources: [
        src('NECTAR', 'com.oplus.powermanager.fuelgaue.PowerControlActivity'),
        src(
          'OPLUS_MANIFEST',
          'com.oplus.powermanager.fuelgaue.PowerControlActivity',
          'android:exported=false in this build.'
        ),
      ],
      knownFailures: [
        {
          error: 'SecurityException',
          note: 'Not exported (android:exported=false) in com.oplus.battery 1.2.5; may work on other builds. Kept for the device run.',
        },
      ],
    }),
    cand({
      id: `${p}.battery-usage-detail.oplus-app-battery-detail`,
      purpose: 'battery-usage-detail',
      intent: act('oplus.intent.action.APP_BATTERY_DETAIL', {
        extras: [str('package_name', '{package}')],
      }),
      opensFor: 'app',
      sources: [
        src(
          'LEGADO',
          'oplus.intent.action.APP_BATTERY_DETAIL',
          'Fact only (GPL-3.0 repo). Sends package_name.'
        ),
      ],
      notes:
        'Single source. The action is NOT declared in the com.oplus.battery 1.2.5 manifest we read, so it may live in another OPLUS package or only on some builds. Device run decides.',
    }),
    cand({
      id: `${p}.battery.oppoguardelf-power-usage-model`,
      purpose: 'battery',
      intent: comp(
        'com.coloros.oppoguardelf',
        'com.coloros.powermanager.fuelgaue.PowerUsageModelActivity'
      ),
      opensFor: 'home',
      sources: [
        src('NK', 'com.coloros.powermanager.fuelgaue.PowerUsageModelActivity'),
        src(
          'DBO_Oppo',
          'com.coloros.powermanager.fuelgaue.PowerUsageModelActivity'
        ),
        src(
          'NECTAR',
          'com.coloros.powermanager.fuelgaue.PowerUsageModelActivity'
        ),
        src(
          'BG',
          'com.coloros.powermanager.fuelga498.PowerUsageModelActivity',
          'BG has the copy typo "fuelga498"; corrected to "fuelgaue".'
        ),
        src(
          'SHIZAKO',
          'com.coloros.powermanager.fuelgaurd.PowerUsageModelActivity',
          'Shizako spells it "fuelgaurd"; corrected to "fuelgaue".'
        ),
      ],
      notes:
        'Typo fix: background-guardian "fuelga498" and Shizako "fuelgaurd" are both wrong; NK/DBO and the OPLUS manifest agree on "fuelgaue".',
    }),
    cand({
      id: `${p}.battery.oppoguardelf-power-saver-mode`,
      purpose: 'battery',
      intent: comp(
        'com.coloros.oppoguardelf',
        'com.coloros.powermanager.fuelgaue.PowerSaverModeActivity'
      ),
      opensFor: 'home',
      sources: [
        src('NK', 'com.coloros.powermanager.fuelgaue.PowerSaverModeActivity'),
        src('NF', 'com.coloros.powermanager.fuelgaue.PowerSaverModeActivity'),
      ],
    }),
    cand({
      id: `${p}.battery.oppoguardelf-power-consumption`,
      purpose: 'battery',
      intent: comp(
        'com.coloros.oppoguardelf',
        'com.coloros.powermanager.fuelgaue.PowerConsumptionActivity'
      ),
      opensFor: 'home',
      sources: [
        src('NK', 'com.coloros.powermanager.fuelgaue.PowerConsumptionActivity'),
        src(
          'DBO_Oppo',
          'com.coloros.powermanager.fuelgaue.PowerConsumptionActivity'
        ),
      ],
    }),
    cand({
      id: `${p}.battery.color-oppoguardelf-power-consumption`,
      purpose: 'battery',
      intent: comp(
        'com.color.oppoguardelf',
        'com.coloros.powermanager.fuelgaue.PowerConsumptionActivity'
      ),
      opensFor: 'home',
      sources: [
        src(
          'DBO_Oppo',
          'com.color.oppoguardelfr',
          'DBO has the typo package "com.color.oppoguardelfr"; corrected to "com.color.oppoguardelf" (DBO p13 on line 24 spells it right).'
        ),
        src('DBO_Oppo', 'com.color.oppoguardelf'),
      ],
      notes: 'Typo fix: oppoguardelfr -> oppoguardelf.',
    }),
    cand({
      id: `${p}.battery.color-oppoguardelf-power-usage-model`,
      purpose: 'battery',
      intent: comp(
        'com.color.oppoguardelf',
        'com.coloros.powermanager.fuelgaue.PowerUsageModelActivity'
      ),
      opensFor: 'home',
      sources: [
        src(
          'DBO_Oppo',
          'com.coloros.powermanager.fuelgaue.PowerUsageModelActivity'
        ),
      ],
    }),
  ];
}

function oplusCommon(p) {
  return [
    cand({
      id: `${p}.battery-optimization.coloros-request`,
      purpose: 'battery-optimization',
      intent: act('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', {
        data: 'package:{package}',
      }),
      opensFor: 'app',
      transparent: false,
      roms: ['coloros', 'realmeui', 'oxygenos'],
      minSdk: 23,
      requires: 'batteryExemptionRequest',
      sources: [
        src(
          'XX_BATT',
          'ColorOS 15.0.2 Android 15 OPPO Find X8s+',
          'XXPermissions device notes: opaque page on ColorOS 15.0.x, transparent on 14.x and 16 beta.'
        ),
      ],
      notes:
        'AOSP dialog; on ColorOS 15 it is an opaque Activity, so re-check on resume (transparent=false). Play policy: only for apps whose core function needs it.',
    }),
    cand({
      id: `${p}.permissions.coloros-permission-list`,
      purpose: 'permissions',
      intent: act('android.settings.APPLICATION_DETAILS_SETTINGS', {
        data: 'package:{package}',
        extras: [
          strList('permissionList', ['android.permission.POST_NOTIFICATIONS']),
          bool('isGetPermission', true),
        ],
      }),
      opensFor: 'app',
      roms: ['coloros', 'realmeui', 'oxygenos'],
      sources: [
        page(
          'OPPO_DOC_12983',
          'Official OPPO doc: App details + permissionList + isGetPermission jumps to the blocked permission.'
        ),
        src('XX_PAGE', 'bundle.putStringArrayList'),
        src('XX_PAGE', 'intent.putExtra'),
      ],
      notes:
        'Runtime permissions only. XXPermissions puts permissionList inside a Bundle; OPPO doc wording should be checked on device (verify both).',
    }),
    cand({
      id: `${p}.permissions.coloros-privacy-permissions`,
      purpose: 'permissions',
      intent: comp(
        'com.coloros.safecenter',
        'com.coloros.privacypermissionsentry.PermissionTopActivity'
      ),
      opensFor: 'home',
      sources: [
        src(
          'THREEMA',
          'com.coloros.privacypermissionsentry.PermissionTopActivity'
        ),
        src(
          'MPMAN',
          'com.coloros.privacypermissionsentry.PermissionTopActivity'
        ),
      ],
    }),
    ...[
      'com.oplus.safecenter',
      'com.coloros.safecenter',
      'com.color.safecenter',
      'com.oppo.safe',
    ].map((pkg) =>
      cand({
        id: `${p}.manager-home.${pkg.replace(/^com\./, '').replace(/\./g, '-')}`,
        purpose: 'manager-home',
        intent: launch(pkg),
        opensFor: 'home',
        sources: [
          src(
            'XX_PAGE',
            `"${pkg}"`,
            'XXPermissions OPPO_SAFE_CENTER_APP_PACKAGE_NAMES, launched via getLaunchIntentForPackage.'
          ),
        ],
      })
    ),
  ];
}

// ---------------------------------------------------------------------------
export const MAKERS = {
  // ------------------------------------------------------------------ Xiaomi
  xiaomi: {
    name: 'Xiaomi (Redmi, POCO)',
    aliases: { brands: ['xiaomi', 'redmi', 'poco'], manufacturers: ['xiaomi'] },
    roms: ['hyperos', 'miui'],
    aggressiveness: 5,
    aggressivenessSource: dkmaScore('xiaomi', 'award 5, position 2'),
    dkmaUrl: DKMA('xiaomi'),
    notes:
      'MIUI/HyperOS: autostart state is not readable via public API (opt-in react-native-push-doctor-miui probe only). When "MIUI optimization" is off (persist.sys.miui_optimization), permission pages open but grants do nothing (XXPermissions #38). On MIUI/HyperOS the full-screen-intent fallback after the AOSP page is Settings root, not the app notification page (XXPermissions UseFullScreenIntentPermission). Do not use romVersion bounds for MIUI: ro.miui.ui.version.name ("V12", "V125", "V130") is not monotonic after normalisation; use sdk bounds.',
    candidates: [
      cand({
        id: 'xiaomi.autostart.securitycenter',
        purpose: 'autostart',
        intent: comp(
          'com.miui.securitycenter',
          'com.miui.permcenter.autostart.AutoStartManagementActivity'
        ),
        opensFor: 'list',
        roms: ['hyperos', 'miui'],
        sources: [
          src(
            'AS',
            'com.miui.permcenter.autostart.AutoStartManagementActivity'
          ),
          src(
            'DBO_Xiaomi',
            'com.miui.securitycenter'
          ),
          src(
            'ASF',
            'com.miui.permcenter.autostart.AutoStartManagementActivity'
          ),
          src(
            'THREEMA',
            'com.miui.permcenter.autostart.AutoStartManagementActivity'
          ),
          src(
            'PIBOLT',
            'com.miui.permcenter.autostart.AutoStartManagementActivity'
          ),
          src('DKMA_xiaomi', 'Open *Security app > Permissions > Auto-start*'),
        ],
        notes:
          'The de-facto standard. Many listings share one lineage (AutoStarter 2021); independent lineages: DBO, Threema, Pi-Bolt.',
      }),
      cand({
        id: 'xiaomi.autostart.op-auto-start',
        purpose: 'autostart',
        intent: act('miui.intent.action.OP_AUTO_START', {
          categories: [DEFAULT],
        }),
        opensFor: 'list',
        roms: ['miui'],
        sources: [
          src(
            'THREEMA',
            'miui.intent.action.OP_AUTO_START'
          ),
          src(
            'DBO_Xiaomi',
            'miui.intent.action.OP_AUTO_START',
            'In a commented-out block in DBO.'
          ),
        ],
        notes:
          'Action form of the autostart list; resolves to the same securitycenter activity (DBO comment). Kept MIUI-only (seed + sources are MIUI-era); a HyperOS device run may widen it.',
      }),
      cand({
        id: 'xiaomi.autostart.app-perm-editor',
        purpose: 'autostart',
        intent: act('miui.intent.action.APP_PERM_EDITOR', {
          extras: [str('extra_pkgname', '{package}')],
        }),
        opensFor: 'app',
        roms: ['hyperos', 'miui'],
        sources: [
          src(
            'DKMA_xiaomi',
            'On MIUI 14, there is a new permission to start from the background',
            'MIUI 14 moved per-app "Background autostart" into App permissions.'
          ),
          src('XX_PAGE', 'miui.intent.action.APP_PERM_EDITOR'),
        ],
        notes:
          'Per-app permission editor. On MIUI 14+ the "Background autostart" toggle lives here (DKMA). Last autostart fallback.',
      }),
      cand({
        id: 'xiaomi.battery.hidden-apps-config',
        purpose: 'battery',
        intent: comp(
          'com.miui.powerkeeper',
          'com.miui.powerkeeper.ui.HiddenAppsConfigActivity',
          {
            extras: [
              str('package_name', '{package}'),
              str('package_label', '{package}'),
            ],
          }
        ),
        opensFor: 'app',
        roms: ['hyperos', 'miui'],
        sources: [
          src(
            'PIBOLT',
            'com.miui.powerkeeper.ui.HiddenAppsConfigActivity',
            "With extras package_name + package_label (opens this app's page)."
          ),
          src(
            'LIFEDASH',
            '.putExtra("package_name", pkg)',
            'Comment: "The app\'s own page in MIUI and HyperOS battery saver".'
          ),
          src(
            'DBO_Xiaomi',
            'MIUI_ACTION_POWER_SAVE_EXTRA_NAME = "package_name"'
          ),
          src(
            'DBO_Xiaomi',
            'com.miui.powerkeeper.ui.HiddenAppsConfigActivity'
          ),
          src('SHIZAKO', 'com.miui.powerkeeper.ui.HiddenAppsConfigActivity'),
        ],
        notes:
          'Per-app "Battery saver" page: user picks "No restrictions". package_label is a display label; the contract has no {appLabel} placeholder yet, so {package} is used (asked the lead for an additive {appLabel}).',
      }),
      cand({
        id: 'xiaomi.battery.power-hide-mode',
        purpose: 'battery',
        intent: act('miui.intent.action.POWER_HIDE_MODE_APP_LIST', {
          categories: [DEFAULT],
        }),
        opensFor: 'list',
        roms: ['hyperos', 'miui'],
        sources: [
          src(
            'THREEMA',
            'miui.intent.action.POWER_HIDE_MODE_APP_LIST'
          ),
          src(
            'LIFEDASH',
            'miui.intent.action.POWER_HIDE_MODE_APP_LIST'
          ),
          src(
            'DBO_Xiaomi',
            'miui.intent.action.POWER_HIDE_MODE_APP_LIST'
          ),
        ],
        notes: 'List form of the battery-saver page.',
      }),
      cand({
        id: 'xiaomi.battery.hidden-apps-container',
        purpose: 'battery',
        intent: comp(
          'com.miui.powerkeeper',
          'com.miui.powerkeeper.ui.HiddenAppsContainerManagementActivity'
        ),
        opensFor: 'list',
        roms: ['hyperos', 'miui'],
        sources: [
          src(
            'SHIZAKO',
            'com.miui.powerkeeper.ui.HiddenAppsContainerManagementActivity'
          ),
          src(
            'DBO_Xiaomi',
            'com.miui.powerkeeper.ui.HiddenAppsContainerManagementActivity',
            'DBO comment: target of POWER_HIDE_MODE_APP_LIST.'
          ),
        ],
      }),
      cand({
        id: 'xiaomi.battery.power-settings',
        purpose: 'battery',
        intent: comp(
          'com.miui.securitycenter',
          'com.miui.powercenter.PowerSettings'
        ),
        opensFor: 'home',
        roms: ['hyperos', 'miui'],
        sources: [
          src('ASF', 'com.miui.powercenter.PowerSettings'),
          src('BG', 'com.miui.powercenter.PowerSettings'),
          src('SHIZAKO', 'com.miui.powercenter.PowerSettings'),
          src(
            'DBO_Xiaomi',
            'com.miui.powercenter.PowerSettings',
            'DBO marks it "TODO TEST".'
          ),
        ],
        notes: 'Global battery screen of the Security app.',
      }),
      cand({
        id: 'xiaomi.battery-optimization.request',
        purpose: 'battery-optimization',
        intent: act('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', {
          data: 'package:{package}',
        }),
        opensFor: 'app',
        transparent: false,
        roms: ['hyperos', 'miui'],
        minSdk: 30,
        requires: 'batteryExemptionRequest',
        sources: [
          src(
            'XX_BATT',
            'PermissionVersion.isAndroid11',
            'Android 11+ MIUI/HyperOS replaces the AOSP dialog with an opaque Xiaomi page.'
          ),
          src(
            'XX_BATT',
            'DeviceOs.isHyperOs',
            'Already-granted: on MIUI the page opens and closes at once; HyperOS still shows it.'
          ),
          src(
            'XX_BATT',
            'final int xiaomiPhoneDefaultWaitTime = 1000;',
            'Re-check needs ~1000 ms on MIUI (Android 11+) and HyperOS 1.x; HyperOS 2 on Android 15 is fine at 200 ms.'
          ),
        ],
        notes:
          'Same AOSP action as aosp.battery-optimization.request, with Xiaomi quirks: opaque page (re-check on resume), wait ~1 s before re-checking on MIUI/HyperOS 1.',
      }),
      cand({
        id: 'xiaomi.permissions.app-perm-editor',
        purpose: 'permissions',
        intent: act('miui.intent.action.APP_PERM_EDITOR', {
          extras: [str('extra_pkgname', '{package}')],
        }),
        opensFor: 'app',
        roms: ['hyperos', 'miui'],
        sources: [
          src('XX_PAGE', 'miui.intent.action.APP_PERM_EDITOR'),
          src(
            'XX_PAGE',
            'context.getPackageName'
          ),
          src(
            'DBO_Xiaomi',
            'miui.intent.action.APP_PERM_EDITOR'
          ),
        ],
        notes:
          'Grants do nothing when MIUI optimization is off (XXPermissions #38).',
      }),
      cand({
        id: 'xiaomi.permissions.permissions-editor-v8',
        purpose: 'permissions',
        intent: act('miui.intent.action.APP_PERM_EDITOR', {
          component: {
            package: 'com.miui.securitycenter',
            class: 'com.miui.permcenter.permissions.PermissionsEditorActivity',
          },
          extras: [str('extra_pkgname', '{package}')],
        }),
        opensFor: 'app',
        roms: ['miui'],
        sources: [
          src(
            'DBO_Xiaomi',
            'com.miui.permcenter.permissions.PermissionsEditorActivity',
            'DBO "MIUI V8" (commented-out block).'
          ),
        ],
      }),
      cand({
        id: 'xiaomi.permissions.app-permissions-editor-v6',
        purpose: 'permissions',
        intent: act('miui.intent.action.APP_PERM_EDITOR', {
          component: {
            package: 'com.miui.securitycenter',
            class:
              'com.miui.permcenter.permissions.AppPermissionsEditorActivity',
          },
          extras: [str('extra_pkgname', '{package}')],
        }),
        opensFor: 'app',
        roms: ['miui'],
        sources: [
          src(
            'DBO_Xiaomi',
            'com.miui.permcenter.permissions.AppPermissionsEditorActivity',
            'DBO "MIUI V6/V7" (commented-out block).'
          ),
        ],
      }),
      cand({
        id: 'xiaomi.manager-home.app-manager',
        purpose: 'manager-home',
        intent: act('miui.intent.action.APP_MANAGER'),
        opensFor: 'list',
        sources: [
          src('XX_PAGE', 'miui.intent.action.APP_MANAGER'),
        ],
      }),
      cand({
        id: 'xiaomi.manager-home.security-center',
        purpose: 'manager-home',
        intent: act('miui.intent.action.SECURITY_CENTER'),
        opensFor: 'home',
        sources: [
          src('XX_PAGE', 'miui.intent.action.SECURITY_CENTER'),
        ],
      }),
      cand({
        id: 'xiaomi.manager-home.securitycenter',
        purpose: 'manager-home',
        intent: launch('com.miui.securitycenter'),
        opensFor: 'home',
        sources: [
          src(
            'XX_PAGE',
            'com.miui.securitycenter'
          ),
        ],
      }),
    ],
  },

  // ----------------------------------------------------------------- Samsung
  samsung: {
    name: 'Samsung',
    aliases: { brands: ['samsung'], manufacturers: ['samsung'] },
    roms: ['oneui'],
    aggressiveness: 5,
    aggressivenessSource: dkmaScore('samsung', 'award 5, position 4'),
    dkmaUrl: DKMA('samsung'),
    notes:
      'One UI has no autostart switch. The killer is "Put unused apps to sleep" + the Sleeping / Deep sleeping / Never sleeping lists (Settings > Battery > Background usage limits). No public API reads those lists (DKMA dev: "No known solution"). One report (notifee #480, S9/Android 10) says "Never sleeping" and the Doze whitelist toggle each other; unconfirmed in general. Which component opens "Never sleeping apps" directly is CONFLICT 6: verify on the A22.',
    candidates: [
      cand({
        id: 'samsung.battery.lool-battery-activity',
        purpose: 'battery',
        intent: comp(
          'com.samsung.android.lool',
          'com.samsung.android.sm.battery.ui.BatteryActivity'
        ),
        opensFor: 'home',
        roms: ['oneui'],
        sources: [
          src(
            'AS',
            'com.samsung.android.sm.battery.ui.BatteryActivity'
          ),
          src('NK', 'com.samsung.android.sm.battery.ui.BatteryActivity'),
          src(
            'ASF',
            'com.samsung.android.sm.battery.ui.BatteryActivity'
          ),
          src(
            'THREEMA',
            'com.samsung.android.sm.battery.ui.BatteryActivity'
          ),
          src(
            'PIBOLT',
            'com.samsung.android.sm.battery.ui.BatteryActivity'
          ),
          src(
            'LIFEDASH',
            'com.samsung.android.sm.battery.ui.BatteryActivity'
          ),
        ],
        notes:
          'Device care > Battery (newer class path). From here: Background usage limits > Never sleeping apps.',
      }),
      cand({
        id: 'samsung.battery.action-battery',
        purpose: 'battery',
        intent: act('com.samsung.android.sm.ACTION_BATTERY'),
        opensFor: 'home',
        roms: ['oneui'],
        sources: [
          src(
            'DBO_Samsung',
            'com.samsung.android.sm.ACTION_BATTERY',
            'DBO tries this action before the components.'
          ),
        ],
        notes:
          'Action form; survives Device care class moves if Samsung kept the filter.',
      }),
      cand({
        id: 'samsung.battery.lool-battery-activity-legacy',
        purpose: 'battery',
        intent: comp(
          'com.samsung.android.lool',
          'com.samsung.android.sm.ui.battery.BatteryActivity'
        ),
        opensFor: 'home',
        roms: ['oneui'],
        sources: [
          src(
            'AS',
            'com.samsung.android.sm.ui.battery.BatteryActivity'
          ),
          src(
            'DBO_Samsung',
            'com.samsung.android.lool'
          ),
          src(
            'TRACCAR',
            'com.samsung.android.sm.ui.battery.BatteryActivity'
          ),
          src(
            'SZKOLNY',
            'com.samsung.android.sm.ui.battery.BatteryActivity'
          ),
        ],
        notes: 'Older Device care class path.',
      }),
      cand({
        id: 'samsung.battery.sm-battery-activity',
        purpose: 'battery',
        intent: comp(
          'com.samsung.android.sm',
          'com.samsung.android.sm.ui.battery.BatteryActivity'
        ),
        opensFor: 'home',
        sources: [
          src(
            'NK',
            'com.samsung.android.sm.ui.battery.BatteryActivity'
          ),
          src(
            'DBO_Samsung',
            'com.samsung.android.sm'
          ),
          src(
            'NECTAR',
            'com.samsung.android.sm.ui.battery.BatteryActivity'
          ),
        ],
        notes: 'Smart Manager era (pre-Device care, Android 5-8).',
      }),
      cand({
        id: 'samsung.battery.sm-battery-activity-new-path',
        purpose: 'battery',
        intent: comp(
          'com.samsung.android.sm',
          'com.samsung.android.sm.battery.ui.BatteryActivity'
        ),
        opensFor: 'home',
        sources: [
          src(
            'PIBOLT',
            'com.samsung.android.sm.battery.ui.BatteryActivity'
          ),
        ],
        notes: 'Single source.',
      }),
      cand({
        id: 'samsung.battery.sm-cn-battery-activity',
        purpose: 'battery',
        intent: comp(
          'com.samsung.android.sm_cn',
          'com.samsung.android.sm.ui.battery.BatteryActivity'
        ),
        opensFor: 'home',
        sources: [
          src(
            'DBO_Samsung',
            'com.samsung.android.sm_cn'
          ),
        ],
        notes: 'China-SKU Smart Manager package.',
      }),
      cand({
        id: 'samsung.sleeping-apps.checkable-app-list',
        purpose: 'sleeping-apps',
        intent: comp(
          'com.samsung.android.lool',
          'com.samsung.android.sm.battery.ui.usage.CheckableAppListActivity'
        ),
        opensFor: 'list',
        roms: ['oneui'],
        sources: [
          src(
            'AS',
            'com.samsung.android.sm.battery.ui.usage.CheckableAppListActivity'
          ),
          src(
            'SHIZAKO',
            'com.samsung.android.sm.battery.ui.usage.CheckableAppListActivity'
          ),
          page(
            'AS_ISSUE_86',
            'AutoStarter on Samsung opens "Sleeping apps" instead of "Never sleeping apps".'
          ),
        ],
        knownFailures: [
          {
            error: 'wrong-page',
            note: 'May open "Sleeping apps" (where the user must REMOVE the app) instead of "Never sleeping apps" (where the user ADDS it). Guidance text must cover both.',
            source: {
              name: 'AutoStarter issue #86',
              url: 'https://github.com/judemanutd/AutoStarter/issues/86',
              retrieved: '2026-12-07',
            },
          },
        ],
        notes: 'CONFLICT 6 (which list opens). Top A22 verification target.',
      }),
      cand({
        id: 'samsung.permissions.appops-details',
        purpose: 'permissions',
        intent: comp(
          'com.android.settings',
          'com.android.settings.Settings$AppOpsDetailsActivity',
          {
            data: 'package:{package}',
            extras: [
              {
                key: ':settings:show_fragment_args',
                type: 'bundle',
                value: [str('package', '{package}')],
              },
            ],
          }
        ),
        opensFor: 'app',
        roms: ['oneui'],
        sources: [
          src(
            'XX_PAGE',
            'com.android.settings.Settings$AppOpsDetailsActivity'
          ),
          src(
            'XX_PAGE',
            'intent.putExtra'
          ),
        ],
        notes:
          'One UI app-ops permission page. Bundle extra cannot be passed through `adb am start` (verify script records it as skipped).',
      }),
      cand({
        id: 'samsung.autostart.sm-cn-auto-run',
        purpose: 'autostart',
        intent: comp(
          'com.samsung.android.sm_cn',
          'com.samsung.android.sm.ui.ram.AutoRunActivity'
        ),
        opensFor: 'list',
        sources: [
          src('MPMAN', 'com.samsung.android.sm.ui.ram.AutoRunActivity'),
        ],
        notes:
          'China-SKU only; global One UI has no autostart list. Single source.',
      }),
      cand({
        id: 'samsung.autostart.memorymanager-ram',
        purpose: 'autostart',
        intent: comp(
          'com.samsung.memorymanager',
          'com.samsung.memorymanager.RamActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Samsung',
            'com.samsung.memorymanager.RamActivity',
            'Declared in DBO, which reports autostart as unavailable on Samsung.'
          ),
        ],
        notes:
          'Pre-Lollipop legacy. Expected ActivityNotFound on every One UI device.',
      }),
    ],
  },

  // -------------------------------------------------------------------- OPPO
  oppo: {
    name: 'OPPO',
    aliases: { brands: ['oppo'], manufacturers: ['oppo'] },
    roms: ['coloros'],
    aggressiveness: 4,
    aggressivenessSource: dkmaScore('oppo', 'award 4, position 8'),
    dkmaUrl: DKMA('oppo'),
    notes:
      'ColorOS 6+: App info > "Allow Auto Start-up" / "Auto launch" plus App info > Battery usage > "Allow background activity". ColorOS 12+ moved battery/startup screens to com.oplus.battery, whose activities are permission-guarded in the 1.2.5 manifest: expect SecurityException and fall back to App info.',
    candidates: [
      ...oplusAutostart('oppo'),
      ...oplusBattery('oppo'),
      ...oplusCommon('oppo'),
    ],
  },

  // ------------------------------------------------------------------ realme
  realme: {
    name: 'realme',
    aliases: { brands: ['realme'], manufacturers: ['realme'] },
    roms: ['realmeui', 'coloros'],
    aggressiveness: 3,
    aggressivenessSource: dkmaScore('realme', 'award 3, position 12'),
    dkmaUrl: DKMA('realme'),
    notes:
      'realme UI is a ColorOS branch: same OPLUS packages. Settings > Battery > (Power saving settings >) App battery management.',
    candidates: [
      ...oplusAutostart('realme'),
      ...oplusBattery('realme'),
      ...oplusCommon('realme'),
    ],
  },

  // ----------------------------------------------------------------- OnePlus
  oneplus: {
    name: 'OnePlus',
    aliases: { brands: ['oneplus'], manufacturers: ['oneplus'] },
    roms: ['oxygenos', 'h2os', 'coloros'],
    aggressiveness: 5,
    aggressivenessSource: dkmaScore('oneplus', 'award 5, position 3'),
    dkmaUrl: DKMA('oneplus'),
    notes:
      'OxygenOS 12+ is built on ColorOS, so the OPLUS rows come first; com.oneplus.security rows are for OxygenOS <= 11. OnePlus has been reported to revert "Don\'t optimize" randomly; locking the app in Recents helps (DKMA).',
    candidates: [
      ...oplusAutostart('oneplus'),
      cand({
        id: 'oneplus.autostart.chain-launch',
        purpose: 'autostart',
        intent: comp(
          'com.oneplus.security',
          'com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity'
        ),
        opensFor: 'list',
        roms: ['oxygenos', 'h2os'],
        sources: [
          src(
            'AS',
            'com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity'
          ),
          src(
            'DBO_OnePlus',
            'com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity'
          ),
          src(
            'NECTAR',
            'com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity'
          ),
          page(
            'AS_ISSUE_87',
            'Reported failing on OnePlus Android 11 (issue title).'
          ),
        ],
        knownFailures: [
          {
            error: 'ActivityNotFoundException',
            note: 'Reported on OnePlus with Android 11 (AutoStarter #67, #87; titles only).',
          },
        ],
        notes: 'OxygenOS <= 11 "App auto-launch".',
      }),
      cand({
        id: 'oneplus.autostart.autorun-main',
        purpose: 'autostart',
        intent: comp(
          'com.oneplus.security',
          'com.oneplus.security.autorun.AutorunMainActivity'
        ),
        opensFor: 'list',
        roms: ['oxygenos', 'h2os'],
        sources: [
          src(
            'DBO_OnePlus',
            'com.oneplus.security.autorun.AutorunMainActivity'
          ),
        ],
      }),
      ...oplusBattery('oneplus'),
      cand({
        id: 'oneplus.battery.background-optimize',
        purpose: 'battery',
        intent: act('com.android.settings.action.BACKGROUND_OPTIMIZE'),
        opensFor: 'list',
        roms: ['oxygenos', 'h2os'],
        sources: [
          src(
            'AS',
            'com.android.settings.action.BACKGROUND_OPTIMIZE'
          ),
        ],
        notes: 'OnePlus battery optimization list (OxygenOS).',
      }),
      cand({
        id: 'oneplus.battery.high-power-app',
        purpose: 'battery',
        intent: comp(
          'com.oneplus.security',
          'com.oneplus.security.highpowerapp.view.HighPowerAppActivity'
        ),
        opensFor: 'list',
        roms: ['oxygenos', 'h2os'],
        sources: [
          src(
            'DBO_OnePlus',
            'com.oneplus.security.highpowerapp.view.HighPowerAppActivity'
          ),
        ],
      }),
      cand({
        id: 'oneplus.background-activity.manage-background-apps',
        purpose: 'background-activity',
        intent: comp(
          'com.oneplus.security',
          'com.oneplus.security.cleanbackground.view.ManageBackgroundAppListActivity'
        ),
        opensFor: 'list',
        roms: ['oxygenos', 'h2os'],
        sources: [
          src(
            'DBO_OnePlus',
            'com.oneplus.security.cleanbackground.view.ManageBackgroundAppListActivity'
          ),
        ],
      }),
      ...oplusCommon('oneplus'),
    ],
  },

  // -------------------------------------------------------------------- vivo
  vivo: {
    name: 'vivo (iQOO)',
    aliases: { brands: ['vivo', 'iqoo'], manufacturers: ['vivo'] },
    roms: ['originos', 'funtouchos'],
    aggressiveness: 3,
    aggressivenessSource: dkmaScore('vivo', 'award 3, position 11'),
    dkmaUrl: DKMA('vivo'),
    notes:
      'CONFLICT 3 (order): AutoStarter/notify-kit try com.iqoo.secure AddWhiteListActivity first, auto_start_flutter (2026) tries com.vivo.permissionmanager first. We follow the newer source; the device run decides. Battery > "High background power consumption" is a separate switch (background-activity).',
    candidates: [
      cand({
        id: 'vivo.autostart.permissionmanager-bg-startup',
        purpose: 'autostart',
        intent: comp(
          'com.vivo.permissionmanager',
          'com.vivo.permissionmanager.activity.BgStartUpManagerActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'ASF',
            'com.vivo.permissionmanager.activity.BgStartUpManagerActivity'
          ),
          src(
            'AS',
            'com.vivo.permissionmanager.activity.BgStartUpManagerActivity'
          ),
          src(
            'DBO_Vivo',
            'com.vivo.permissionmanager.activity.BgStartUpManagerActivity'
          ),
          src(
            'THREEMA',
            'com.vivo.permissionmanager.activity.BgStartUpManagerActivity'
          ),
          src(
            'PIBOLT',
            'com.vivo.permissionmanager.activity.BgStartUpManagerActivity'
          ),
        ],
      }),
      cand({
        id: 'vivo.autostart.iqoo-bg-startup',
        purpose: 'autostart',
        intent: comp(
          'com.iqoo.secure',
          'com.iqoo.secure.ui.phoneoptimize.BgStartUpManager'
        ),
        opensFor: 'list',
        sources: [
          src('AS', 'com.iqoo.secure.ui.phoneoptimize.BgStartUpManager'),
          src(
            'DBO_Vivo',
            'com.iqoo.secure.ui.phoneoptimize.BgStartUpManager'
          ),
          src('TRACCAR', 'com.iqoo.secure.ui.phoneoptimize.BgStartUpManager'),
        ],
        notes:
          'Funtouch OS <= 2.6 "i Manager > App manager > Autostart manager" (DKMA).',
      }),
      cand({
        id: 'vivo.autostart.iqoo-add-white-list',
        purpose: 'autostart',
        intent: comp(
          'com.iqoo.secure',
          'com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'AS',
            'com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity'
          ),
          src(
            'DBO_Vivo',
            'com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity'
          ),
          src(
            'THREEMA',
            'com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity'
          ),
        ],
        notes:
          'AutoStarter/notify-kit primary for vivo. Name suggests a whitelist (protected apps) rather than autostart.',
      }),
      cand({
        id: 'vivo.autostart.iqoo-bgstartupmanager-action',
        purpose: 'autostart',
        intent: act('com.iqoo.secure.BGSTARTUPMANAGER'),
        opensFor: 'list',
        sources: [
          src('MPMAN', 'com.iqoo.secure.BGSTARTUPMANAGER'),
        ],
        notes: 'Single source.',
      }),
      cand({
        id: 'vivo.autostart.permissionmanager-purview-tab',
        purpose: 'autostart',
        intent: comp(
          'com.vivo.permissionmanager',
          'com.vivo.permissionmanager.activity.PurviewTabActivity'
        ),
        opensFor: 'home',
        sources: [
          src('PANO', 'com.vivo.permissionmanager.activity.PurviewTabActivity'),
        ],
        notes:
          'Permission manager home (tabs); autostart is one tab. Single source.',
      }),
      cand({
        id: 'vivo.battery.iqoo-power-saving-manager',
        purpose: 'battery',
        intent: comp(
          'com.iqoo.powersaving',
          'com.iqoo.powersaving.PowerSavingManagerActivity'
        ),
        opensFor: 'home',
        sources: [
          src(
            'LEGADO',
            'com.iqoo.powersaving.PowerSavingManagerActivity',
            'Fact only (GPL-3.0 repo).'
          ),
        ],
        notes: 'Single source; older vivo/iQOO power-saving manager home.',
      }),
      cand({
        id: 'vivo.background-activity.excessive-power',
        purpose: 'background-activity',
        intent: comp(
          'com.vivo.abe',
          'com.vivo.applicationbehaviorengine.ui.ExcessivePowerManagerActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Vivo',
            'com.vivo.abe'
          ),
          src(
            'BG',
            'com.vivo.applicationbehaviorengine.ui.ExcessivePowerManagerActivity'
          ),
          src(
            'SHIZAKO',
            'com.vivo.applicationbehaviorengine.ui.ExcessivePowerManagerActivity'
          ),
          src(
            'DKMA_vivo',
            '## Allow the app to keep running even during high power consumption'
          ),
        ],
        notes: '"High background power consumption" list: allow the app.',
      }),
      ...['com.iqoo.secure', 'com.bairenkeji.icaller'].map((pkg) =>
        cand({
          id: `vivo.manager-home.${pkg.replace(/^com\./, '').replace(/\./g, '-')}`,
          purpose: 'manager-home',
          intent: launch(pkg),
          opensFor: 'home',
          sources: [
            src(
              'XX_PAGE',
              `"${pkg}"`,
              'XXPermissions VIVO_MOBILE_MANAGER_APP_PACKAGE_NAMES (getLaunchIntentForPackage).'
            ),
          ],
        })
      ),
    ],
  },

  // ------------------------------------------------------------------ Huawei
  huawei: {
    name: 'Huawei',
    aliases: { brands: ['huawei'], manufacturers: ['huawei'] },
    roms: ['emui', 'harmonyos', 'harmonyos-next'],
    aggressiveness: 5,
    aggressivenessSource: dkmaScore('huawei', 'award 5, position 1'),
    dkmaUrl: DKMA('huawei'),
    notes:
      'EMUI 8+ replaced "Protected apps" and "Startup manager" with "App launch" (Settings > Battery > App launch > Manage manually). On Huawei, "autostart" questions should also try purpose app-launch (getCandidates does this by default). CONFLICT 2 (order): notify-kit tries ProtectActivity first, AutoStarter tries StartupNormalAppListActivity first; we try the newer app-launch screens first. EMUI 9+ PowerGenie can still kill apps (DKMA). DBO picks the screen by Phone Manager versionName (4.x/5.x vs >= 5.0); that is not the ROM version, so we encode it as order, not bounds.',
    candidates: [
      cand({
        id: 'huawei.app-launch.startup-app-control',
        purpose: 'app-launch',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Huawei',
            'com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity',
            'DBO uses it for Phone Manager >= 5.0.'
          ),
          src(
            'NK',
            'com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity'
          ),
          src(
            'TRACCAR',
            'com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity'
          ),
          src(
            'PIBOLT',
            'com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity'
          ),
        ],
        notes:
          '"App launch" (EMUI 8-10+): turn off Manage automatically, then allow Auto-launch, Secondary launch and Run in background.',
      }),
      cand({
        id: 'huawei.app-launch.startup-normal',
        purpose: 'app-launch',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'AS',
            'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
          ),
          src(
            'DBO_Huawei',
            'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
            'DBO uses it for Phone Manager 4.x.'
          ),
          src(
            'THREEMA',
            'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
          ),
          src(
            'PIBOLT',
            'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
          ),
          page('AS_ISSUE_84'),
        ],
        knownFailures: [
          {
            error: 'SecurityException',
            note: 'Requires com.huawei.permission.external_app_settings.USE_COMPONENT on P30 / Nova (Android 10): resolves but cannot start. Must be caught.',
            source: {
              name: 'AutoStarter issues #84 / #76',
              url: 'https://github.com/judemanutd/AutoStarter/issues/84',
              retrieved: '2026-12-07',
            },
          },
        ],
      }),
      cand({
        id: 'huawei.autostart.bootapp-manager-action',
        purpose: 'autostart',
        intent: act('huawei.intent.action.HSM_BOOTAPP_MANAGER'),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Huawei',
            'huawei.intent.action.HSM_BOOTAPP_MANAGER',
            'DBO tries the action first, then the versioned component.'
          ),
        ],
        notes:
          'Startup manager (pre-App-launch EMUI). Actions survive class renames.',
      }),
      cand({
        id: 'huawei.autostart.boot-start',
        purpose: 'autostart',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.systemmanager.optimize.bootstart.BootStartActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Huawei',
            'com.huawei.systemmanager.optimize.bootstart.BootStartActivity',
            'DBO: Phone Manager < 3.3.1.'
          ),
          src(
            'MPMAN',
            'com.huawei.systemmanager.optimize.bootstart.BootStartActivity'
          ),
        ],
      }),
      cand({
        id: 'huawei.autostart.permissionmanager-main',
        purpose: 'autostart',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.permissionmanager.ui.MainActivity'
        ),
        opensFor: 'home',
        sources: [
          src(
            'DBO_Huawei',
            'com.huawei.permissionmanager.ui.MainActivity',
            'DBO: Phone Manager >= 5.0, before V4.'
          ),
        ],
      }),
      cand({
        id: 'huawei.background-activity.protected-apps-action',
        purpose: 'background-activity',
        intent: act('huawei.intent.action.HSM_PROTECTED_APPS'),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Huawei',
            'huawei.intent.action.HSM_PROTECTED_APPS'
          ),
        ],
        notes: '"Protected apps" (EMUI <= 5).',
      }),
      cand({
        id: 'huawei.background-activity.protect-activity',
        purpose: 'background-activity',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.systemmanager.optimize.process.ProtectActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'AS',
            'PACKAGE_HUAWEI_COMPONENT_FALLBACK',
            'AutoStarter Huawei fallback.'
          ),
          src(
            'NK',
            'com.huawei.systemmanager.optimize.process.ProtectActivity',
            'notify-kit Huawei primary (order conflict with AutoStarter).'
          ),
          src(
            'TRACCAR',
            'com.huawei.systemmanager.optimize.process.ProtectActivity'
          ),
          src(
            'DKMA_huawei',
            'Advanced Settings > Battery Manager > Protected apps'
          ),
        ],
        notes: 'Old EMUI "Protected apps". Gone on EMUI 8+.',
      }),
      cand({
        id: 'huawei.notifications.notification-manager-action',
        purpose: 'notifications',
        intent: act('huawei.intent.action.NOTIFICATIONMANAGER'),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Huawei',
            'huawei.intent.action.NOTIFICATIONMANAGER'
          ),
        ],
        notes:
          'Huawei notification manager (legacy). AOSP notification pages come after.',
      }),
      cand({
        id: 'huawei.notifications.notification-management',
        purpose: 'notifications',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.notificationmanager.ui.NotificationManagmentActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Huawei',
            'com.huawei.notificationmanager.ui.NotificationManagmentActivity',
            'DBO comment: target of NOTIFICATIONMANAGER. "Managment" spelling as in source.'
          ),
          src(
            'XX_OVERLAY',
            'com.huawei.notificationmanager.ui.NotificationManagmentActivity',
            'XXPermissions uses it on EMUI 3.0 (Huawei Maimang 3S, Android 4.4).'
          ),
        ],
      }),
      cand({
        id: 'huawei.manager-home.systemmanager',
        purpose: 'manager-home',
        intent: launch('com.huawei.systemmanager'),
        opensFor: 'home',
        sources: [
          src(
            'XX_PAGE',
            'com.huawei.systemmanager'
          ),
        ],
      }),
    ],
  },

  // ------------------------------------------------------------------- Honor
  honor: {
    name: 'Honor',
    aliases: { brands: ['honor'], manufacturers: ['honor'] },
    roms: ['magicos', 'emui'],
    aggressiveness: 4,
    aggressivenessSource: {
      name: 'dontkillmyapp.com huawei (CC-BY-4.0)',
      url: DKMA('huawei'),
      retrieved: '2026-12-07',
      note: 'INFERRED: DKMA has no Honor page. Honor phones before the 2021 split ran Huawei EMUI (DKMA Huawei award 5); MagicOS is unscored, so we use 4.',
    },
    dkmaUrl: DKMA('huawei'),
    notes:
      'CONFLICT 1: AutoStarter/notify-kit/background-guardian map Honor to com.huawei.* (pre-2021 EMUI Honor). Post-split MagicOS uses com.hihonor.systemmanager. The lead\'s rom.ts maps MagicUI to "magicos", so ROM alone cannot split them: hihonor rows are tried first, then com.huawei rows. Old Honor phones may report MANUFACTURER=HUAWEI with BRAND=HONOR; brand matching picks this entry.',
    candidates: [
      cand({
        id: 'honor.app-launch.hihonor-startup-app-control',
        purpose: 'app-launch',
        intent: comp(
          'com.hihonor.systemmanager',
          'com.hihonor.systemmanager.appcontrol.activity.StartupAppControlActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'ASF',
            'com.hihonor.systemmanager.appcontrol.activity.StartupAppControlActivity'
          ),
        ],
        notes: 'Single source.',
      }),
      cand({
        id: 'honor.app-launch.hihonor-startup-normal',
        purpose: 'app-launch',
        intent: comp(
          'com.hihonor.systemmanager',
          'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'ASF',
            'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
          ),
          src(
            'PIBOLT',
            'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
          ),
          src(
            'NECTAR',
            'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
          ),
          src(
            'SHIZAKO',
            'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
          ),
        ],
      }),
      cand({
        id: 'honor.app-launch.huawei-startup-normal',
        purpose: 'app-launch',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'BG',
            'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
            'background-guardian maps "honor" here.',
            { after: '"honor" to listOf(' }
          ),
        ],
        knownFailures: [
          {
            error: 'SecurityException',
            note: 'Same USE_COMPONENT guard as on Huawei (AutoStarter #84).',
          },
        ],
        notes: 'Pre-2021 EMUI Honor devices.',
      }),
      cand({
        id: 'honor.app-launch.huawei-startup-app-control',
        purpose: 'app-launch',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'ASF',
            'com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity',
            'auto_start_flutter shares its huawei list with honor.'
          ),
        ],
      }),
      cand({
        id: 'honor.background-activity.hihonor-protect',
        purpose: 'background-activity',
        intent: comp(
          'com.hihonor.systemmanager',
          'com.hihonor.systemmanager.optimize.process.ProtectActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'ASF',
            'com.hihonor.systemmanager.optimize.process.ProtectActivity'
          ),
          src(
            'NECTAR',
            'com.hihonor.systemmanager.optimize.process.ProtectActivity'
          ),
        ],
      }),
      cand({
        id: 'honor.background-activity.huawei-protect',
        purpose: 'background-activity',
        intent: comp(
          'com.huawei.systemmanager',
          'com.huawei.systemmanager.optimize.process.ProtectActivity'
        ),
        opensFor: 'list',
        sources: [
          src('AS', 'PACKAGE_HONOR_COMPONENT', 'AutoStarter Honor primary.'),
          src(
            'NK',
            'com.huawei.systemmanager.optimize.process.ProtectActivity',
            'notify-kit "honor" case.',
            { after: 'case "honor":' }
          ),
        ],
        notes: 'Old EMUI Honor "Protected apps".',
      }),
      cand({
        id: 'honor.manager-home.hihonor-systemmanager',
        purpose: 'manager-home',
        intent: launch('com.hihonor.systemmanager'),
        opensFor: 'home',
        sources: [
          src(
            'ASF',
            'com.hihonor.systemmanager',
            'Package name attested by auto_start_flutter; the launch-intent form is ours.'
          ),
        ],
      }),
      cand({
        id: 'honor.manager-home.huawei-systemmanager',
        purpose: 'manager-home',
        intent: launch('com.huawei.systemmanager'),
        opensFor: 'home',
        sources: [
          src(
            'XX_PAGE',
            'com.huawei.systemmanager'
          ),
        ],
      }),
    ],
  },

  // -------------------------------------------------------------------- Asus
  asus: {
    name: 'Asus',
    aliases: { brands: ['asus'], manufacturers: ['asus'] },
    roms: ['rogui'],
    aggressiveness: 4,
    aggressivenessSource: dkmaScore('asus', 'award 4, position 6'),
    dkmaUrl: DKMA('asus'),
    notes:
      'Mobile Manager > PowerMaster: turn off "Clean up in suspend" and "Auto-deny apps from auto starting" (DKMA).',
    candidates: [
      cand({
        id: 'asus.autostart.function-entry',
        purpose: 'autostart',
        intent: comp(
          'com.asus.mobilemanager',
          'com.asus.mobilemanager.entry.FunctionActivity',
          { data: 'mobilemanager://function/entry/AutoStart' }
        ),
        opensFor: 'list',
        sources: [
          src(
            'NK',
            'mobilemanager://function/entry/AutoStart',
            'notify-kit Asus entry (FunctionActivity + data URI).'
          ),
          src('NF', 'mobilemanager://function/entry/AutoStart'),
        ],
        notes:
          'auto_start_flutter and background-guardian launch FunctionActivity WITHOUT the data URI (see asus.manager-home.function-entry).',
      }),
      cand({
        id: 'asus.autostart.autostart-activity',
        purpose: 'autostart',
        intent: comp(
          'com.asus.mobilemanager',
          'com.asus.mobilemanager.autostart.AutoStartActivity'
        ),
        opensFor: 'list',
        sources: [
          src('AS', 'com.asus.mobilemanager.autostart.AutoStartActivity'),
          src(
            'DBO_Asus',
            'com.asus.mobilemanager.autostart.AutoStartActivity',
            'DBO adds extra showNotice=true.'
          ),
          src('ASF', 'com.asus.mobilemanager.autostart.AutoStartActivity'),
          page('AS_ISSUE_78', 'Fails on Zenfone 6 (title only).'),
        ],
        knownFailures: [
          {
            error: 'ActivityNotFoundException',
            note: 'Reported on Zenfone 6 (AutoStarter #78, title only).',
          },
        ],
      }),
      cand({
        id: 'asus.battery.power-saver-settings',
        purpose: 'battery',
        intent: comp(
          'com.asus.mobilemanager',
          'com.asus.mobilemanager.powersaver.PowerSaverSettings'
        ),
        opensFor: 'home',
        sources: [
          src('AS', 'com.asus.mobilemanager.powersaver.PowerSaverSettings'),
          src('NK', 'com.asus.mobilemanager.powersaver.PowerSaverSettings'),
          src('SQ', 'com.asus.mobilemanager.powersaver.PowerSaverSettings'),
          src(
            'SHIZAKO',
            'com.asus.mobilemanager.powersaver.PowerSaverSettings'
          ),
        ],
        notes: 'PowerMaster settings.',
      }),
      cand({
        id: 'asus.manager-home.function-entry',
        purpose: 'manager-home',
        intent: comp(
          'com.asus.mobilemanager',
          'com.asus.mobilemanager.entry.FunctionActivity'
        ),
        opensFor: 'home',
        sources: [
          src(
            'ASF',
            'com.asus.mobilemanager.entry.FunctionActivity'
          ),
          src('BG', 'com.asus.mobilemanager.entry.FunctionActivity'),
        ],
      }),
      cand({
        id: 'asus.manager-home.main',
        purpose: 'manager-home',
        intent: comp(
          'com.asus.mobilemanager',
          'com.asus.mobilemanager.MainActivity'
        ),
        opensFor: 'home',
        sources: [
          src('THREEMA', 'com.asus.mobilemanager.MainActivity'),
          src('TRACCAR', 'com.asus.mobilemanager.MainActivity'),
        ],
      }),
    ],
  },

  // ------------------------------------------------------------------ Lenovo
  lenovo: {
    name: 'Lenovo (ZUK)',
    aliases: { brands: ['lenovo', 'zuk'], manufacturers: ['lenovo'] },
    roms: ['zui', 'zuxos'],
    aggressiveness: 3,
    aggressivenessSource: dkmaScore('lenovo', 'award 3, position 10'),
    dkmaUrl: DKMA('lenovo'),
    notes:
      'CONFLICT 4: two class names for the high-power list; one of them is wrong. Both kept, device run decides.',
    candidates: [
      cand({
        id: 'lenovo.battery.high-power-app-list',
        purpose: 'battery',
        intent: comp(
          'com.lenovo.powersetting',
          'com.lenovo.powersetting.ui.Settings$HighPowerAppListActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'SQ',
            'com.lenovo.powersetting.ui.Settings$HighPowerAppListActivity'
          ),
        ],
      }),
      cand({
        id: 'lenovo.battery.high-power-applications',
        purpose: 'battery',
        intent: comp(
          'com.lenovo.powersetting',
          'com.lenovo.powersetting.ui.Settings$HighPowerApplicationsActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'ASF',
            'com.lenovo.powersetting.ui.Settings',
            'Listed twice in auto_start_flutter (duplicate line).'
          ),
        ],
      }),
      cand({
        id: 'lenovo.background-activity.pure-background',
        purpose: 'background-activity',
        intent: comp(
          'com.lenovo.security',
          'com.lenovo.security.purebackground.PureBackgroundActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'BG',
            'com.lenovo.security.purebackground.PureBackgroundActivity'
          ),
        ],
      }),
    ],
  },

  // ------------------------------------------------------------------- Meizu
  meizu: {
    name: 'Meizu',
    aliases: { brands: ['meizu'], manufacturers: ['meizu'] },
    roms: ['flyme'],
    aggressiveness: 4,
    aggressivenessSource: dkmaScore('meizu', 'award 4, position 5'),
    dkmaUrl: DKMA('meizu'),
    notes:
      'Typo fix: notify-kit/notifee use com.meizu.safe.security.SHOW_APPSEC as a CLASS name; it is an ACTION (XXPermissions, DBO). DBO picks power screens by Security app versionName (2.2 / 3.4 / 3.7); encoded as order.',
    candidates: [
      cand({
        id: 'meizu.autostart.show-appsec',
        purpose: 'autostart',
        intent: act('com.meizu.safe.security.SHOW_APPSEC', {
          categories: [DEFAULT],
          extras: [str('packageName', '{package}')],
        }),
        opensFor: 'app',
        sources: [
          src(
            'DBO_Meizu',
            'com.meizu.safe.security.SHOW_APPSEC',
            'DBO uses it for autostart.'
          ),
          src('XX_PAGE', 'com.meizu.safe.security.SHOW_APPSEC'),
          src(
            'NK',
            'com.meizu.safe.security.SHOW_APPSEC',
            'Wrong in notify-kit: action used as class name.'
          ),
        ],
        notes:
          'Per-app permission page of the Security app (background running toggle lives here).',
      }),
      cand({
        id: 'meizu.battery.power-app-killed-action',
        purpose: 'battery',
        intent: act('com.meizu.power.PowerAppKilledNotification'),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Meizu',
            'com.meizu.power.PowerAppKilledNotification'
          ),
        ],
      }),
      cand({
        id: 'meizu.battery.power-app-permission',
        purpose: 'battery',
        intent: comp(
          'com.meizu.safe',
          'com.meizu.safe.powerui.PowerAppPermissionActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Meizu',
            'com.meizu.safe.powerui.PowerAppPermissionActivity',
            'Security app 3.7+.'
          ),
          src('BG', 'com.meizu.safe.powerui.PowerAppPermissionActivity'),
          src('SHIZAKO', 'com.meizu.safe.powerui.PowerAppPermissionActivity'),
        ],
      }),
      cand({
        id: 'meizu.battery.app-power-manager',
        purpose: 'battery',
        intent: comp(
          'com.meizu.safe',
          'com.meizu.safe.powerui.AppPowerManagerActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Meizu',
            'com.meizu.safe.powerui.AppPowerManagerActivity',
            'Security app 3.4.'
          ),
        ],
      }),
      cand({
        id: 'meizu.battery.rubbish-clean-main',
        purpose: 'battery',
        intent: comp(
          'com.meizu.safe',
          'com.meizu.safe.cleaner.RubbishCleanMainActivity'
        ),
        opensFor: 'home',
        sources: [
          src(
            'DBO_Meizu',
            'com.meizu.safe.cleaner.RubbishCleanMainActivity',
            'Security app 2.2.'
          ),
        ],
        notes: 'Legacy cleaner screen.',
      }),
      cand({
        id: 'meizu.background-activity.smart-bg',
        purpose: 'background-activity',
        intent: comp(
          'com.meizu.safe',
          'com.meizu.safe.permission.SmartBGActivity'
        ),
        opensFor: 'list',
        sources: [
          src('SQ', 'com.meizu.safe.permission.SmartBGActivity'),
          src('ASF', 'com.meizu.safe.permission.SmartBGActivity'),
        ],
      }),
      cand({
        id: 'meizu.permissions.show-appsec',
        purpose: 'permissions',
        intent: act('com.meizu.safe.security.SHOW_APPSEC', {
          categories: [DEFAULT],
          extras: [str('packageName', '{package}')],
        }),
        opensFor: 'app',
        sources: [
          src('XX_PAGE', 'context.getPackageName'),
          src('DBO_Meizu', 'MEIZU_DEFAULT_EXTRA_PACKAGE = "packageName"'),
        ],
      }),
      cand({
        id: 'meizu.permissions.permission-app',
        purpose: 'permissions',
        intent: comp(
          'com.meizu.safe',
          'com.meizu.safe.permission.PermissionAppActivity'
        ),
        opensFor: 'list',
        sources: [
          src('ASF', 'com.meizu.safe.permission.PermissionAppActivity'),
        ],
      }),
      cand({
        id: 'meizu.notifications.notification-activity',
        purpose: 'notifications',
        intent: comp(
          'com.meizu.safe',
          'com.meizu.safe.permission.NotificationActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Meizu',
            'com.meizu.safe.permission.NotificationActivity',
            'DBO: Security app 3.7 / 4.1.'
          ),
        ],
      }),
    ],
  },

  // -------------------------------------------------------------------- Letv
  letv: {
    name: 'LeEco (Letv)',
    aliases: {
      brands: ['letv', 'leeco'],
      manufacturers: ['letv', 'leeco', 'lemobile'],
    },
    roms: ['eui'],
    aggressiveness: 3,
    aggressivenessSource: {
      name: 'auto-start managers in AutoStarter / DBO',
      url: 'https://github.com/judemanutd/AutoStarter',
      retrieved: '2026-12-07',
      note: 'INFERRED: not scored by DKMA. Set to 3 because EUI ships an autostart manager and a background-app manager.',
    },
    notes:
      'Typo fix: notify-kit attaches the Asus mobilemanager:// data URI to the Letv intent (copy-paste); removed.',
    candidates: [
      cand({
        id: 'letv.autostart.autoboot-manage',
        purpose: 'autostart',
        intent: comp(
          'com.letv.android.letvsafe',
          'com.letv.android.letvsafe.AutobootManageActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'AS',
            'com.letv.android.letvsafe.AutobootManageActivity'
          ),
          src('DBO_Letv', 'com.letv.android.letvsafe.AutobootManageActivity'),
          src('THREEMA', 'com.letv.android.letvsafe.AutobootManageActivity'),
          src(
            'NK',
            'com.letv.android.letvsafe.AutobootManageActivity',
            'notify-kit adds the Asus data URI on the next line (bug); not copied.'
          ),
        ],
      }),
      cand({
        id: 'letv.background-activity.background-app-manage',
        purpose: 'background-activity',
        intent: comp(
          'com.letv.android.letvsafe',
          'com.letv.android.letvsafe.BackgroundAppManageActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_Letv',
            'com.letv.android.letvsafe.BackgroundAppManageActivity'
          ),
        ],
      }),
    ],
  },

  // ------------------------------------------------------------- Nokia / HMD
  nokia: {
    name: 'Nokia (HMD Global)',
    aliases: {
      brands: ['nokia', 'hmd'],
      manufacturers: ['hmd global', 'nokia'],
    },
    roms: ['stock'],
    aggressiveness: 0,
    aggressivenessSource: dkmaScore(
      'hmd-global',
      'award 0 (HMD disabled the Evenwell power saver on Pie+ in 2019)'
    ),
    dkmaUrl: DKMA('hmd-global'),
    notes:
      'Old Nokia (Android 8.x) shipped the Evenwell "Power saver" (com.evenwell.powersaving.g3) and Nokia 3.1/5.1 DuraSpeed. AutoStarter declared the wrong <queries> prefix com.evenwell.powersaving; the real package is com.evenwell.powersaving.g3.',
    candidates: [
      cand({
        id: 'nokia.background-activity.evenwell-exception',
        purpose: 'background-activity',
        intent: comp(
          'com.evenwell.powersaving.g3',
          'com.evenwell.powersaving.g3.exception.PowerSaverExceptionActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'AS',
            'com.evenwell.powersaving.g3.exception.PowerSaverExceptionActivity'
          ),
          src(
            'SQ',
            'com.evenwell.powersaving.g3.exception.PowerSaverExceptionActivity'
          ),
          src(
            'ASF',
            'com.evenwell.powersaving.g3.exception.PowerSaverExceptionActivity'
          ),
          src(
            'PANO',
            'com.evenwell.powersaving.g3.exception.PowerSaverExceptionActivity'
          ),
        ],
        notes: 'Power saver exception list (old Nokia, Android 8.x).',
      }),
    ],
  },

  // --------------------------------------------------------------------- HTC
  htc: {
    name: 'HTC',
    aliases: { brands: ['htc'], manufacturers: ['htc'] },
    roms: ['stock'],
    aggressiveness: 0,
    aggressivenessSource: dkmaScore('htc', 'award 0'),
    dkmaUrl: DKMA('htc'),
    notes:
      'Typo fix: DBO HTC.java has a leading space in the class name (" com.htc.pitroad..."), so DBO can never resolve it.',
    candidates: [
      cand({
        id: 'htc.battery.pitroad-landing',
        purpose: 'battery',
        intent: comp(
          'com.htc.pitroad',
          'com.htc.pitroad.landingpage.activity.LandingPageActivity'
        ),
        opensFor: 'home',
        sources: [
          src('NK', 'com.htc.pitroad.landingpage.activity.LandingPageActivity'),
          src(
            'ASF',
            'com.htc.pitroad.landingpage.activity.LandingPageActivity'
          ),
          src(
            'THREEMA',
            'com.htc.pitroad.landingpage.activity.LandingPageActivity'
          ),
          src(
            'DBO_HTC',
            ' com.htc.pitroad.landingpage.activity.LandingPageActivity',
            'Leading-space typo in DBO; corrected.'
          ),
        ],
        notes: 'HTC Boost+ / power screen.',
      }),
    ],
  },

  // ------------------------------------------------------------ ZTE / nubia
  zte: {
    name: 'ZTE (nubia, RedMagic)',
    aliases: { brands: ['zte', 'nubia'], manufacturers: ['zte', 'nubia'] },
    roms: ['mifavor', 'myos', 'nebulaaios', 'nubiaui', 'redmagicos'],
    aggressiveness: 3,
    aggressivenessSource: {
      name: 'auto_start_flutter / DBO ZTE entries',
      url: 'https://github.com/seena98/auto_start_flutter',
      retrieved: '2026-12-07',
      note: 'INFERRED: not scored by DKMA. Set to 3 because MiFavor ships autostart and background-app managers.',
    },
    candidates: [
      cand({
        id: 'zte.background-activity.background-app-management',
        purpose: 'background-activity',
        intent: comp(
          'com.zte.heartyservice',
          'com.zte.heartyservice.setting.BackgroundAppManagementActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'ASF',
            'com.zte.heartyservice.setting.BackgroundAppManagementActivity'
          ),
        ],
      }),
      cand({
        id: 'zte.background-activity.app-background-management',
        purpose: 'background-activity',
        intent: comp(
          'com.zte.heartyservice',
          'com.zte.heartyservice.setting.AppBackgroundManagementActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'ASF',
            'com.zte.heartyservice.setting.AppBackgroundManagementActivity'
          ),
        ],
      }),
      cand({
        id: 'zte.autostart.app-auto-run-manager',
        purpose: 'autostart',
        intent: comp(
          'com.zte.heartyservice',
          'com.zte.heartyservice.autorun.AppAutoRunManager'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_ZTE',
            'com.zte.heartyservice.autorun.AppAutoRunManager'
          ),
        ],
      }),
      cand({
        id: 'zte.battery.clear-app-settings',
        purpose: 'battery',
        intent: comp(
          'com.zte.heartyservice',
          'com.zte.heartyservice.setting.ClearAppSettingsActivity'
        ),
        opensFor: 'list',
        sources: [
          src(
            'DBO_ZTE',
            'com.zte.heartyservice.setting.ClearAppSettingsActivity'
          ),
        ],
      }),
    ],
  },

  // -------------------------------------------------------- Transsion group
  tecno: transsion(
    'tecno',
    'Tecno',
    'hios',
    ['tecno'],
    ['tecno', 'tecno mobile limited'],
    3,
    dkmaScore('tecno', 'award 3, position 15')
  ),
  infinix: transsion(
    'infinix',
    'Infinix',
    'xos',
    ['infinix'],
    ['infinix', 'infinix mobility limited'],
    3,
    {
      name: 'dontkillmyapp.com tecno (CC-BY-4.0)',
      url: DKMA('tecno'),
      retrieved: '2026-12-07',
      note: 'INFERRED from Tecno (same Transsion Phone Master); Infinix is not scored by DKMA.',
    }
  ),
  itel: transsion(
    'itel',
    'itel',
    'itelos',
    ['itel'],
    ['itel', 'itel mobile limited'],
    3,
    {
      name: 'dontkillmyapp.com tecno (CC-BY-4.0)',
      url: DKMA('tecno'),
      retrieved: '2026-12-07',
      note: 'INFERRED from Tecno (same Transsion group); itel is not scored by DKMA.',
    }
  ),

  // ------------------------------------------------------- Smartisan (XX)
  smartisan: {
    name: 'Smartisan',
    aliases: {
      brands: ['smartisan', 'deltainno'],
      manufacturers: ['smartisan'],
    },
    roms: ['smartisanos'],
    aggressiveness: 2,
    aggressivenessSource: {
      name: 'XXPermissions PermissionSettingPage',
      url: 'https://github.com/getActivity/XXPermissions',
      retrieved: '2026-12-07',
      note: 'INFERRED: not scored by DKMA; ships a security center with its own permission pages.',
    },
    candidates: [
      cand({
        id: 'smartisan.permissions.package-overview-action',
        purpose: 'permissions',
        intent: act('com.smartisanos.security.action.PACKAGE_OVERVIEW'),
        opensFor: 'list',
        sources: [
          src(
            'XX_PAGE',
            '.action.PACKAGE_OVERVIEW',
            'Action = "com.smartisanos.security" + ".action.PACKAGE_OVERVIEW".'
          ),
        ],
      }),
      cand({
        id: 'smartisan.permissions.packages-overview',
        purpose: 'permissions',
        intent: comp(
          'com.smartisanos.security',
          'com.smartisanos.security.PackagesOverview'
        ),
        opensFor: 'list',
        sources: [
          src(
            'XX_PAGE',
            '.PackagesOverview'
          ),
        ],
      }),
      cand({
        id: 'smartisan.manager-home.securitycenter',
        purpose: 'manager-home',
        intent: launch('com.smartisanos.securitycenter'),
        opensFor: 'home',
        sources: [
          src(
            'XX_PAGE',
            'com.smartisanos.securitycenter'
          ),
        ],
      }),
    ],
  },

  // ------------------------------------------- guidance-only (AOSP intents)
  motorola: guidanceOnly(
    'Motorola',
    ['motorola'],
    ['motorola'],
    ['stock'],
    3,
    dkmaScore('motorola', 'award 3, position 13'),
    'motorola',
    'No OEM settings intent found in any studied source. Moto "Battery care" (com.motorola.batterycare) adds "Improve battery while inactive" which can kill apps even when switched off (DKMA). Use AOSP pages: per-app Unrestricted battery (Android 12+), Adaptive battery off.'
  ),
  sony: guidanceOnly(
    'Sony',
    ['sony'],
    ['sony'],
    ['stock'],
    2,
    dkmaScore('sony', 'award 2, position 16'),
    'sony',
    'No OEM intent. STAMINA mode is readable: Settings.Secure "somc.stamina_mode" > 0 (DKMA dev notes). Power-saving feature: Apps > Special app access > Power saving feature > Excepted.'
  ),
  google: guidanceOnly(
    'Google (Pixel, Android One)',
    ['google'],
    ['google'],
    ['stock'],
    0,
    dkmaScore('google', 'award 0'),
    'google',
    'Stock Android. Android 14+ per-app battery has Unrestricted / Optimized / Restricted; isIgnoringBatteryOptimizations() is true only for Unrestricted (notifee #1061).'
  ),
  nothing: guidanceOnly(
    'Nothing',
    ['nothing'],
    ['nothing'],
    ['stock'],
    0,
    {
      name: 'no DKMA page',
      url: DKMA('google'),
      retrieved: '2026-12-07',
      note: 'INFERRED: Nothing OS is near-stock and not scored by DKMA; treated like stock Android (0).',
    },
    'google',
    'Near-stock Android; use AOSP pages.'
  ),
  fairphone: guidanceOnly(
    'Fairphone',
    ['fairphone'],
    ['fairphone'],
    ['stock'],
    0,
    {
      name: 'no DKMA page',
      url: DKMA('google'),
      retrieved: '2026-12-07',
      note: 'INFERRED: stock Android, not scored by DKMA.',
    },
    'google',
    'Stock Android.'
  ),
  wiko: guidanceOnly(
    'Wiko',
    ['wiko'],
    ['wiko'],
    ['unknown'],
    3,
    dkmaScore('wiko', 'award 3, position 9'),
    'wiko',
    'Phone Assistant > Battery: turn off Eco mode and Optimized mode, or whitelist the app; Power saver > Advanced settings > background whitelist (DKMA). No intent in any studied source.'
  ),
  blackview: guidanceOnly(
    'Blackview',
    ['blackview'],
    ['blackview'],
    ['unknown'],
    3,
    dkmaScore('blackview', 'award 3, position 14'),
    'blackview',
    'MediaTek DuraSpeed (Settings > Smart Assist > DuraSpeed): allow the app or turn DuraSpeed off. No intent in any studied source.'
  ),
  ulefone: guidanceOnly(
    'Ulefone (RugOne)',
    ['ulefone', 'rugone'],
    ['ulefone'],
    ['unknown'],
    4,
    dkmaScore('ulefone', 'award 4, position 7'),
    'ulefone',
    'Battery > App launch / Manage apps automatically (manage manually), DuraSpeed off; "Screen Off Killer" (com.pri.screenoff.killer) may reset settings (DKMA). No intent in any studied source.'
  ),
  unihertz: guidanceOnly(
    'Unihertz',
    ['unihertz'],
    ['unihertz'],
    ['unknown'],
    2,
    dkmaScore('unihertz', 'award 2, position 17'),
    'unihertz',
    'Settings > Intelligent assistance > App blocker: untick Boot / Start / Background blocker and Background cleanup for the app (DKMA).'
  ),
  coolpad: guidanceOnly(
    'Coolpad',
    ['coolpad', 'yulong'],
    ['coolpad', 'yulong'],
    ['unknown'],
    2,
    {
      name: 'no DKMA page',
      url: DKMA('general'),
      retrieved: '2026-12-07',
      note: 'INFERRED: not scored by DKMA; brand aliases from getActivity/DeviceCompat DeviceBrand. No OEM intent found.',
    },
    'general',
    'No OEM intent found in any studied source; use AOSP pages.'
  ),
};

function transsion(key, name, rom, brands, manufacturers, score, scoreSource) {
  const itelFirst = key === 'itel';
  const phonemaster = cand({
    id: `${key}.autostart.phonemaster-autostart`,
    purpose: 'autostart',
    intent: comp(
      'com.transsion.phonemaster',
      'com.cyin.himgr.autostart.AutoStartActivity'
    ),
    opensFor: 'list',
    sources: [
      src(
        'ASF',
        'com.cyin.himgr.autostart.AutoStartActivity',
        'auto_start_flutter maps infinix / tecno / itel here.'
      ),
      src('MPMAN', 'com.cyin.himgr.autostart.AutoStartActivity'),
      src('PANO', 'com.cyin.himgr.autostart.AutoStartActivity'),
      src(
        'DKMA_tecno',
        'Go to _Phone Master → Toolbox → Auto-start management'
      ),
    ],
    notes: 'Phone Master > Toolbox > Auto-start management.',
  });
  const itelAutoboot = cand({
    id: `${key}.autostart.itel-autoboot-manager`,
    purpose: 'autostart',
    intent: comp(
      'com.transsion.phonemanager',
      'com.itel.autobootmanager.activity.AutoBootMgrActivity'
    ),
    opensFor: 'list',
    sources: [
      src('THREEMA', 'com.itel.autobootmanager.activity.AutoBootMgrActivity'),
      src('PANO', 'com.itel.autobootmanager.activity.AutoBootMgrActivity'),
    ],
    notes: 'Note the package is com.transsion.phonemanager (not phonemaster).',
  });
  return {
    name: `${name} (Transsion)`,
    aliases: { brands, manufacturers },
    roms: [rom],
    aggressiveness: score,
    aggressivenessSource: scoreSource,
    dkmaUrl: DKMA('tecno'),
    notes:
      'Transsion ROMs have no documented marker property in the studied sources; ROM is inferred from brand (heuristic). Settings > Battery Lab > Battery saving settings: turn off "Power saving management for apps" (DKMA tecno).',
    candidates: [
      ...(itelFirst
        ? [itelAutoboot, phonemaster]
        : [phonemaster, itelAutoboot]),
      cand({
        id: `${key}.manager-home.phonemaster`,
        purpose: 'manager-home',
        intent: launch('com.transsion.phonemaster'),
        opensFor: 'home',
        sources: [
          src(
            'ASF',
            'com.transsion.phonemaster',
            'Package attested by auto_start_flutter; launch-intent form is ours.'
          ),
        ],
      }),
    ],
  };
}

function guidanceOnly(
  name,
  brands,
  manufacturers,
  roms,
  score,
  scoreSource,
  dkmaKey,
  notes
) {
  return {
    name,
    aliases: { brands, manufacturers },
    roms,
    aggressiveness: score,
    aggressivenessSource: scoreSource,
    dkmaUrl: DKMA(dkmaKey),
    notes,
    candidates: [],
  };
}
