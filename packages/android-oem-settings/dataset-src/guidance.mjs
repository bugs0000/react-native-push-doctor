/**
 * Human guidance per maker: short steps in our own words, a risk ranking and
 * links out. Menu paths are facts collected from dontkillmyapp.com (CC BY 4.0,
 * attributed per maker in `sources`) and the reference repos; the wording is
 * ours. `{appName}` is replaced by the app's display name at runtime.
 *
 * Output: data/guidance/guidance.json (schema/guidance.schema.json). Licence CC-BY-4.0.
 */
import { DATASET_VERSION } from './version.mjs';

const RETRIEVED = '2026-12-07';
const dkma = (v) => `https://dontkillmyapp.com/${v}`;
const dkmaSrc = (v) => ({
  name: `dontkillmyapp.com/${v} (CC-BY-4.0)`,
  url: dkma(v),
  retrieved: RETRIEVED,
  note: 'Menu paths and behaviour facts; steps rewritten in our own words.',
});

/** DKMA front-matter position (1 = worst). null = not listed by DKMA. */
const DKMA_POSITION = {
  huawei: 1, xiaomi: 2, oneplus: 3, samsung: 4, meizu: 5, asus: 6, ulefone: 7, oppo: 8, wiko: 9, lenovo: 10,
  vivo: 11, realme: 12, motorola: 13, blackview: 14, tecno: 15, sony: 16, unihertz: 17,
};

const LOCK_RECENTS_GENERIC = [
  'Open {appName}, then open the Recent apps screen.',
  'Long-press the {appName} card (or tap its menu / swipe it down).',
  'Choose "Lock" (padlock). A locked app is not cleared when you clear Recents.',
];

/** Steps per purpose. Keys are dataset purposes plus "lock-in-recents". */
const MAKER_GUIDE = {
  xiaomi: {
    summary: 'MIUI / HyperOS stop apps that are not allowed to autostart and limit them with a per-app battery saver. Both must be changed.',
    steps: {
      autostart: [
        'Open Settings > Apps > Manage apps > {appName}.',
        'Turn on "Autostart". On MIUI 14 and HyperOS it is under App permissions > "Background autostart".',
        'Older MIUI: Security app > Permissions > Autostart > turn on {appName}.',
      ],
      battery: [
        'Open Settings > Apps > Manage apps > {appName} > Battery saver.',
        'Choose "No restrictions".',
      ],
      'battery-optimization': ['Settings > Apps > Manage apps > {appName} > Battery saver > "No restrictions" (Xiaomi replaces the Android battery-optimization dialog with this page).'],
      'lock-in-recents': [
        'Open Recent apps and long-press the {appName} card (or drag it down).',
        'Tap the padlock. Locked apps survive "clear all" and Ultra battery saver.',
      ],
    },
    quirks: [
      'If "MIUI optimization" is off in Developer options, permission changes may not stick.',
      'Ultra battery saver ignores these settings for apps that are not locked.',
    ],
  },
  samsung: {
    summary: 'One UI puts apps you do not open often to sleep and can kill them in the background. Keep {appName} out of the sleeping lists.',
    steps: {
      'sleeping-apps': [
        'Open Settings > Battery > Background usage limits.',
        'Open "Never sleeping apps", tap +, and add {appName}.',
        'Also open "Sleeping apps" and "Deep sleeping apps" and remove {appName} if it is there.',
        'Optional: turn off "Put unused apps to sleep".',
      ],
      battery: [
        'Open Settings > Apps > {appName} > Battery.',
        'Choose "Unrestricted".',
      ],
      'battery-optimization': ['Settings > Apps > {appName} > Battery > "Unrestricted" (Android 12+). Older One UI: Battery > Battery optimization > All apps > {appName} > Don\'t optimize.'],
      'lock-in-recents': ['Open Recent apps, tap the {appName} icon at the top of its card, choose "Keep open" (older One UI: "Lock this app").'],
    },
    quirks: [
      'Samsung can add apps back to the sleeping lists after an update; check again after big updates.',
      'Device care "Auto optimization" and "Adaptive battery" can also restrict apps.',
    ],
  },
  oppo: {
    summary: 'ColorOS blocks apps from starting on their own and freezes them in the background unless both are allowed.',
    steps: {
      autostart: ['Open Settings > Apps > App management > {appName}.', 'Turn on "Auto launch" (older: "Allow Auto Start-up").'],
      'background-activity': ['In the same App info page, open Battery usage.', 'Turn on "Allow background activity" (and "Allow foreground activity").'],
      battery: ['Settings > Battery > More settings: turn off "Optimise battery use" / "Sleep standby optimisation" if notifications arrive late.'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
  },
  realme: {
    summary: 'realme UI groups its limits under Battery. Allow auto-launch and background activity for {appName}.',
    steps: {
      autostart: ['Open Settings > Battery > (Power saving settings >) App battery management > {appName}.', 'Turn on "Allow auto launch".'],
      'background-activity': ['On the same page turn on "Allow background activity" and "Allow foreground activity".', 'Turn off "Optimise battery use" for {appName}.'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
    quirks: ['"Sleep standby optimisation" turns the network off at night; turn it off if night-time notifications matter.'],
  },
  oneplus: {
    summary: 'OnePlus kills background apps aggressively and has been seen resetting "Don\'t optimise". OxygenOS 12+ uses the ColorOS screens.',
    steps: {
      autostart: ['Open Settings > Apps > {appName}.', 'Turn on "Auto launch" (older OxygenOS: "App auto-launch").'],
      'background-activity': ['App info > Battery usage > turn on "Allow background activity".'],
      'battery-optimization': ['Settings > Battery > Battery optimisation > All apps > {appName} > "Don\'t optimise".'],
      battery: ['Settings > Battery > Advanced settings: turn off "Optimise battery use"/"Deep optimisation" and "Sleep standby optimisation".'],
      'lock-in-recents': ['Open Recent apps, tap the menu on the {appName} card and choose "Lock". This also stops OnePlus from undoing the battery setting.'],
    },
  },
  vivo: {
    summary: 'vivo / iQOO need autostart AND high background power use allowed for {appName}.',
    steps: {
      autostart: ['Open Settings > Apps > Autostart (older: i Manager > App manager > Autostart manager).', 'Turn on {appName}.'],
      'background-activity': ['Settings > Battery > "High background power consumption" (or "Background power consumption management").', 'Allow {appName}.'],
      battery: ['Settings > Apps > {appName} > Battery: allow "unrestricted" use where offered.'],
      'lock-in-recents': ['Open Recent apps, swipe the {appName} card down (or use its menu) and tap the lock.'],
    },
  },
  huawei: {
    summary: 'Huawei is the most aggressive maker. Set {appName} to "Manage manually" in App launch and allow every switch.',
    steps: {
      'app-launch': [
        'Open Settings > Battery > App launch (or Settings > Apps > App launch).',
        'Find {appName} and turn off "Manage automatically".',
        'In the pop-up turn on Auto-launch, Secondary launch and Run in background.',
      ],
      autostart: ['On EMUI 8 and newer, autostart is part of App launch (see above). Older EMUI: Phone Manager > Startup manager > allow {appName}.'],
      'background-activity': ['Older EMUI (5 and below): Phone Manager > Protected apps > protect {appName}.'],
      'battery-optimization': ['Settings > Apps > Advanced > Ignore battery optimisation > All apps > {appName} > Allow.'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
    quirks: ['EMUI 9+ "PowerGenie" may still kill apps that are not on Huawei\'s own list; there is no user switch for it.'],
  },
  honor: {
    summary: 'Honor (MagicOS, and older EMUI) works like Huawei: use App launch and allow everything for {appName}.',
    steps: {
      'app-launch': [
        'Open Settings > Battery > App launch (or Settings > Apps > App launch).',
        'Turn off "Manage automatically" for {appName}.',
        'Turn on Auto-launch, Secondary launch and Run in background.',
      ],
      'battery-optimization': ['Settings > Apps > {appName} > Battery: allow background activity / do not optimise.'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
  },
  asus: {
    summary: 'Asus PowerMaster cleans up apps when the screen is off and blocks autostart by default.',
    steps: {
      autostart: ['Open Mobile Manager > Auto-start manager (or PowerMaster > Auto-start manager).', 'Allow {appName}.'],
      battery: ['Mobile Manager > PowerMaster > Settings: turn off "Clean up in suspend" and "Auto-deny apps from auto starting".'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
  },
  lenovo: {
    summary: 'Lenovo kills apps swiped away from Recents and can restrict high-power apps.',
    steps: {
      battery: ['Settings > Battery > Power manager / High power apps: allow {appName}.'],
      'background-activity': ['Security / Pure background: allow {appName} to run in the background.'],
      'lock-in-recents': ['Open Recent apps and tap the padlock on the {appName} card. Do not swipe it away.'],
    },
  },
  meizu: {
    summary: 'Flyme limits background running per app in the Security app.',
    steps: {
      autostart: ['Open Security > Permissions > {appName}.', 'Allow "Run in background" / auto start.'],
      battery: ['Settings > Advanced settings > Battery manager: set Power plan to Performance and mark {appName} as Protected.'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
  },
  letv: {
    summary: 'EUI (LeEco) has an autostart manager and a background-app manager.',
    steps: {
      autostart: ['Open the Security / Manager app > Autostart manager and allow {appName}.'],
      'background-activity': ['Manager app > Background app management: allow {appName}.'],
    },
  },
  nokia: {
    summary: 'Modern Nokia phones are close to stock Android. Old models (Android 8.x) had the Evenwell "Power saver" that killed apps.',
    steps: {
      'battery-optimization': ['Settings > Apps > {appName} > Battery: choose "Unrestricted" (or not optimised).'],
      'background-activity': ['Old Nokia only: Settings > Battery > Battery saver exceptions (Evenwell Power saver) > add {appName}.'],
    },
  },
  htc: {
    summary: 'HTC uses standard Android battery optimisation.',
    steps: { 'battery-optimization': ['Settings > Power > Battery optimisation > All apps > {appName} > "Don\'t optimise".'] },
  },
  zte: {
    summary: 'ZTE / nubia MiFavor ships an autostart manager and background-app management.',
    steps: {
      autostart: ['Open the Phone Manager (heartyservice) > Autostart management and allow {appName}.'],
      'background-activity': ['Settings > Apps > Background app management: allow {appName} to run in the background.'],
    },
  },
  tecno: {
    summary: 'Tecno HiOS uses Phone Master to block auto-start and to save power per app.',
    steps: {
      autostart: ['Open Phone Master > Toolbox > Auto-start management.', 'Allow {appName}.'],
      battery: ['Settings > Battery Lab > Battery saving settings: turn off "Power saving management for apps" (or exclude {appName}).'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
    quirks: ['Phone Master "Screen-off push block" and "Screen-off sleep" can block notifications; turn them off.'],
  },
  infinix: {
    summary: 'Infinix XOS shares Transsion Phone Master with Tecno.',
    steps: {
      autostart: ['Open Phone Master > Toolbox > Auto-start management.', 'Allow {appName}.'],
      battery: ['Settings > Battery: exclude {appName} from power saving for apps.'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
  },
  itel: {
    summary: 'itel shares the Transsion phone manager.',
    steps: {
      autostart: ['Open Phone Manager > Auto-start (Autoboot) management.', 'Allow {appName}.'],
      'lock-in-recents': LOCK_RECENTS_GENERIC,
    },
  },
  smartisan: {
    summary: 'Smartisan OS controls background and autostart in its Security center.',
    steps: { permissions: ['Open Security center > App permissions > {appName} and allow background running and autostart.'] },
  },
  motorola: {
    summary: 'Motorola is close to stock Android, but "Battery care" and hidden background limits can stop apps.',
    steps: {
      'background-activity': ['Open Settings > Apps > {appName} > App battery usage.', 'Turn on "Allow background usage", tap the option and choose "Unrestricted".'],
      battery: ['Settings > Battery: turn off "Adaptive battery" and "Improve battery while inactive".'],
    },
    quirks: ['Search Settings for "managing background apps" on some models.'],
  },
  sony: {
    summary: 'Sony STAMINA mode stops background work. Keep it off or exempt {appName}.',
    steps: {
      'power-saver': ['Settings > Battery: turn off STAMINA mode (or set STAMINA level away from "Prefer battery time").'],
      'background-activity': ['Settings > Apps > Special app access > Power saving feature: set {appName} to "Excepted".'],
      'battery-optimization': ['Settings > Battery > Battery optimisation > Apps > {appName}: not optimised.'],
    },
  },
  google: {
    summary: 'Stock Android. Only the standard battery and background settings matter.',
    steps: {
      'battery-usage-detail': ['Settings > Apps > {appName} > App battery usage: choose "Unrestricted" (Android 12+), and make sure "Allow background usage" is on.'],
      'battery-optimization': ['Older Android: Settings > Apps > {appName} > Battery > Battery optimisation > All apps > {appName} > Not optimised.'],
    },
  },
  nothing: {
    summary: 'Nothing OS is near-stock Android.',
    steps: { 'battery-usage-detail': ['Settings > Apps > {appName} > Battery: choose "Unrestricted".'] },
  },
  fairphone: {
    summary: 'Fairphone ships near-stock Android: the standard battery optimisation exemption is enough.',
    steps: { 'battery-usage-detail': ['Settings > Apps > {appName} > Battery: choose "Unrestricted".'] },
  },
  wiko: {
    summary: 'Wiko Phone Assistant has Eco mode and an optimisation list that stop background apps.',
    steps: {
      battery: ['Open Phone Assistant > Battery: turn off "Eco mode".', 'In "Optimized mode", turn it off or exclude {appName}.'],
      'background-activity': ['Power saver > Advanced settings > background whitelist: add {appName}.'],
    },
  },
  blackview: {
    summary: 'Blackview uses MediaTek DuraSpeed, which starves background apps.',
    steps: {
      'background-activity': ['Settings > Smart Assist > DuraSpeed: allow {appName}, or turn DuraSpeed off.'],
      'battery-optimization': ['Settings > Apps > {appName} > Battery > Battery optimisation: "Don\'t optimise".'],
    },
  },
  ulefone: {
    summary: 'Ulefone combines App launch limits, DuraSpeed and a screen-off killer.',
    steps: {
      'app-launch': ['Settings > Battery > App launch (or "Manage apps automatically"): turn off the master switch.', 'Set {appName} to manage manually with Auto-launch, Secondary launch and Run in background on.'],
      'battery-usage-detail': ['Settings > Apps > {appName} > Battery: "Unrestricted".'],
      'background-activity': ['Settings > DuraSpeed: turn it off.'],
    },
    quirks: ['DuraSpeed and the screen-off killer may switch themselves back on; check again later.'],
  },
  unihertz: {
    summary: 'Unihertz has an "App blocker" that blocks boot, start and background running.',
    steps: {
      'background-activity': ['Settings > Intelligent assistance > App blocker (or search "App blocker").', 'Open {appName} and untick Boot blocker, Start blocker, Background blocker and Background cleanup.'],
    },
  },
  coolpad: {
    summary: 'No maker-specific screen is known. Use the standard Android settings.',
    steps: { 'battery-usage-detail': ['Settings > Apps > {appName} > Battery: allow background use / do not optimise.'] },
  },
};

const GENERIC = {
  summary: 'Unknown or stock maker: use the standard Android settings.',
  steps: {
    'battery-usage-detail': ['Settings > Apps > {appName} > App battery usage: "Unrestricted" (Android 12+).'],
    'battery-optimization': ['Settings > Apps > Special app access > Battery optimisation > All apps > {appName} > Don\'t optimise.'],
    'background-activity': ['Settings > Apps > {appName} > Battery: make sure background usage is allowed (not "Restricted").'],
    notifications: ['Settings > Apps > {appName} > Notifications: turn notifications on and check each category.'],
    'data-saver': ['Settings > Network > Data Saver > Unrestricted data: turn on {appName}.'],
    'lock-in-recents': LOCK_RECENTS_GENERIC,
  },
  sources: [dkmaSrc('general')],
};

const CONFLICTS = [
  {
    id: 'C1',
    title: 'Honor: com.huawei.systemmanager vs com.hihonor.systemmanager',
    candidates: ['honor.app-launch.hihonor-startup-normal', 'honor.app-launch.huawei-startup-normal', 'honor.background-activity.hihonor-protect', 'honor.background-activity.huawei-protect'],
    status: 'open',
    resolution: 'Both kept, hihonor first (post-2021 MagicOS), com.huawei second (pre-split EMUI Honor). Typo fix in spirit: AutoStarter / notify-kit / background-guardian map all Honor to com.huawei.*.',
  },
  {
    id: 'C2',
    title: 'Huawei order: ProtectActivity first (notify-kit) vs StartupNormalAppListActivity first (AutoStarter)',
    candidates: ['huawei.app-launch.startup-app-control', 'huawei.app-launch.startup-normal', 'huawei.background-activity.protect-activity'],
    status: 'open',
    resolution: 'Different purposes: App launch (EMUI 8+) vs Protected apps (EMUI <= 5). App-launch screens first; StartupNormal may throw SecurityException USE_COMPONENT (AutoStarter #84/#76).',
  },
  {
    id: 'C3',
    title: 'vivo order: AutoStarter/notify-kit (iqoo AddWhiteList first) vs auto_start_flutter (permissionmanager first)',
    candidates: ['vivo.autostart.permissionmanager-bg-startup', 'vivo.autostart.iqoo-bg-startup', 'vivo.autostart.iqoo-add-white-list'],
    status: 'open',
    resolution: 'Newest source wins until a device run: permissionmanager first.',
  },
  {
    id: 'C4',
    title: 'Lenovo: Settings$HighPowerAppListActivity (squareetlabs) vs Settings$HighPowerApplicationsActivity (auto_start_flutter)',
    candidates: ['lenovo.battery.high-power-app-list', 'lenovo.battery.high-power-applications'],
    status: 'open',
    resolution: 'One name is wrong. Both kept; device run decides.',
  },
  {
    id: 'C5',
    title: 'OnePlus on ColorOS base: com.oplus.battery StartupAppListActivity (unlisted before auto_start_flutter #30)',
    candidates: ['oneplus.autostart.oplus-battery-startup', 'oppo.autostart.oplus-battery-startup', 'realme.autostart.oplus-battery-startup'],
    status: 'open',
    resolution: 'Added for OPPO, realme and OnePlus. The com.oplus.battery 1.2.5 manifest guards it with oplus.permission.OPLUS_COMPONENT_SAFE: expect SecurityException on some builds.',
  },
  {
    id: 'C6',
    title: 'Samsung: which component opens "Never sleeping apps"?',
    candidates: ['samsung.sleeping-apps.checkable-app-list', 'samsung.battery.lool-battery-activity'],
    status: 'open',
    resolution: 'CheckableAppListActivity opened "Sleeping apps" in AutoStarter #86. Top target for the A22 run (verify-on-device.mjs records the focused activity).',
  },
  {
    id: 'C7',
    title: 'Copied typos fixed',
    candidates: [
      'oppo.battery.oppoguardelf-power-usage-model',
      'oppo.battery.color-oppoguardelf-power-consumption',
      'meizu.autostart.show-appsec',
      'letv.autostart.autoboot-manage',
      'htc.battery.pitroad-landing',
    ],
    status: 'resolved',
    resolution:
      'background-guardian "fuelga498" and Shizako "fuelgaurd" -> "fuelgaue"; DBO "com.color.oppoguardelfr" -> "com.color.oppoguardelf"; notify-kit Meizu SHOW_APPSEC used as a class -> action; notify-kit Letv carries the Asus data URI -> removed; DBO HTC class with a leading space -> trimmed.',
  },
  {
    id: 'C8',
    title: 'AutoStarter <queries> uses package prefixes, not packages',
    candidates: [],
    status: 'resolved',
    resolution: 'referencedPackages() returns the real package names (com.samsung.android.lool, com.oneplus.security, com.evenwell.powersaving.g3, ...) for the config plugin.',
  },
];

function risk(score) {
  if (score >= 5) return 'severe';
  if (score >= 4) return 'high';
  if (score >= 3) return 'moderate';
  if (score >= 2) return 'low';
  return 'minimal';
}

/** Build data/guidance/guidance.json from the built dataset (for scores). */
export function GUIDANCE(dataset) {
  const makers = {};
  for (const [key, m] of Object.entries(dataset.makers)) {
    const g = MAKER_GUIDE[key];
    if (!g) throw new Error(`guidance missing for maker ${key}`);
    const inferred = /INFERRED/.test(m.aggressivenessSource?.note ?? '');
    const dkmaKey = (m.dkmaUrl ?? '').replace('https://dontkillmyapp.com/', '') || 'general';
    makers[key] = {
      name: m.name,
      risk: risk(m.aggressiveness),
      aggressiveness: m.aggressiveness,
      aggressivenessInferred: inferred,
      dkmaPosition: DKMA_POSITION[key] ?? null,
      summary: g.summary,
      steps: g.steps,
      ...(g.quirks ? { quirks: g.quirks } : {}),
      links: [
        ...(m.dkmaUrl ? [{ title: `dontkillmyapp.com: ${m.name}`, url: m.dkmaUrl }] : []),
        { title: 'dontkillmyapp.com: general advice', url: dkma('general') },
      ],
      sources: [dkmaSrc(dkmaKey)],
    };
  }
  const ranking = Object.entries(makers)
    .sort(([, a], [, b]) => b.aggressiveness - a.aggressiveness || (a.dkmaPosition ?? 999) - (b.dkmaPosition ?? 999))
    .map(([key, g], i) => ({ rank: i + 1, maker: key, name: g.name, aggressiveness: g.aggressiveness, risk: g.risk, dkmaPosition: g.dkmaPosition, inferred: g.aggressivenessInferred }));
  return {
    $schema: '../schema/guidance.schema.json',
    schemaVersion: 1,
    datasetVersion: DATASET_VERSION,
    license: 'CC-BY-4.0',
    attribution: [
      {
        name: 'dontkillmyapp.com (CC-BY-4.0)',
        url: 'https://dontkillmyapp.com/',
        retrieved: RETRIEVED,
        note: 'Facts (menu paths, scores) from dontkillmyapp.com, licensed CC BY 4.0. Steps rewritten; no text copied verbatim.',
      },
    ],
    placeholders: ['{appName}'],
    riskScale: {
      severe: 'aggressiveness 5 (dontkillmyapp award 5)',
      high: 'aggressiveness 4',
      moderate: 'aggressiveness 3',
      low: 'aggressiveness 2',
      minimal: 'aggressiveness 0-1 (stock-like)',
    },
    ranking,
    makers,
    generic: GENERIC,
    conflicts: CONFLICTS,
  };
}
