/**
 * Every word the health screen shows. Pass `strings` (deep partial) to
 * translate or re-word anything. `{app}` is replaced by the `appName` prop.
 *
 * Copy rules: sentence case, plain verbs, say what happens and what to do.
 * Item copy is keyed by the stable DiagnosisItem id (CONTRACT.md §2).
 */
import type { Profile } from '../contract';
import type { DeepPartial } from './theme';

export interface ItemCopy {
  /** Shown when status is problem / unknown. */
  title?: string;
  /**
   * Title used instead of `title` when the item has a subject (a channel or
   * group). `{subject}` is the user-visible channel name when the runtime
   * reports one, else the id. Two blocked channels then read differently.
   */
  subjectTitle?: string;
  /** `okTitle` for items with a subject. */
  subjectOkTitle?: string;
  detail?: string;
  /** Shown in the "Passed" list (status ok). */
  okTitle?: string;
  /** Fix button label. */
  fixLabel?: string;
  /** For items apps cannot read: the "it is already right" answer. */
  attestLabel?: string;
}

export type SectionKey =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'unknown'
  | 'ok'
  | 'info'
  | 'notApplicable';

export interface HealthStrings {
  /** BCP-47 tag of this pack (for the report and accessibility). */
  locale: string;
  title: string;
  back: string;
  sections: Record<SectionKey, string>;
  /** Plural noun for what this app's notifications are, per profile. */
  profileNoun: Record<Profile | 'default', string>;
  /** Human profile name for the "Tuned for" chip. */
  profileName: Record<Profile | 'custom', string>;
  tunedFor: string;
  headline: {
    blocking: string;
    delaying: string;
    unknownOnly: string;
    allGood: string;
    /** No check could run (native part missing, Expo Go, web). */
    notChecked: string;
    fixing: string;
    loading: string;
  };
  summary: {
    toFix: string;
    toConfirm: string;
    score: string;
    passed: string;
    needChange: string;
    needChangeOne: string;
    onlyYou: string;
    onlyYouOne: string;
    allGoodTail: string;
    notCheckedBody: string;
    /** Ring centre when nothing could be checked. */
    notCheckedShort: string;
    fixingTail: string;
    loadingBody: string;
    a11yRing: string;
  };
  meta: {
    checkedNow: string;
    checkedAgo: string;
    checking: string;
    recheck: string;
  };
  source: {
    certain: string;
    likely: string;
    heuristic: string;
    userAttested: string;
    probe: string;
    unknown: string;
    dataset: string;
  };
  fix: {
    defaultLabel: string;
    showHow: string;
    opening: string;
    away: string;
    checking: string;
    checkingTail: string;
    fixed: string;
    fixedTail: string;
    still: string;
    stillTail: string;
    askTitle: string;
    askYes: string;
    askNo: string;
    attestOk: string;
    noScreen: string;
    failed: string;
    tryAgain: string;
    openSettings: string;
    didIt: string;
    welcomeBack: string;
    welcomeBackBody: string;
    needsFlag: string;
    noSetting: string;
  };
  steps: {
    title: string;
    subtitle: string;
    subtitleMaker: string;
    disclaimer: string;
    disclaimerRom: string;
    /** Heading above maker help links. */
    moreHelp: string;
    /** Accessibility hint on a help link. */
    a11yOpensBrowser: string;
    close: string;
    a11yStep: string;
  };
  list: {
    passedRows: string;
    show: string;
    hide: string;
    details: string;
    notApplicableRows: string;
  };
  footer: {
    share: string;
    dev: string;
    privacy: string;
  };
  dev: {
    title: string;
    subtitle: string;
    severity: string;
    baseSeverity: string;
    status: string;
    confidence: string;
    source: string;
    fixPath: string;
    none: string;
    report: string;
    shareJson: string;
    close: string;
  };
  error: {
    title: string;
    body: string;
    nativeMissing: string;
    retry: string;
    copy: string;
  };
  empty: { title: string; body: string };
  announce: {
    fixed: string;
    still: string;
    checking: string;
  };
  device: {
    phone: string;
    os: string;
    skin: string;
    dataset: string;
    profile: string;
    library: string;
  };
  /** Per-item copy, keyed by DiagnosisItem.id. */
  items: Record<string, ItemCopy>;
}

export const EN_ITEMS: Record<string, ItemCopy> = {
  // Android: notifications
  'android.notifications.permission-denied': {
    title: 'Notifications are turned off for {app}',
    detail:
      'Android blocks every notification from {app} until you allow them.',
    okTitle: 'Notifications allowed',
    fixLabel: 'Allow notifications',
  },
  'android.notifications.blocked': {
    title: 'Notifications are turned off for {app}',
    detail:
      'All notifications from {app} are switched off in Settings, so nothing shows.',
    okTitle: 'Notifications allowed',
    fixLabel: 'Turn on',
  },
  'android.notifications.paused': {
    title: '{app} notifications are paused',
    detail: 'Android paused this app because it was not used for a while.',
    okTitle: 'Not paused',
    fixLabel: 'Resume',
  },
  'android.channel.blocked': {
    title: 'A notification category is switched off',
    subjectTitle: '“{subject}” notifications are switched off',
    detail: 'Notifications in this category never show, even when they arrive.',
    okTitle: 'Notification categories on',
    subjectOkTitle: '“{subject}” notifications on',
    fixLabel: 'Turn on',
  },
  'android.channel.missing': {
    title: 'A notification category is missing',
    subjectTitle: 'The “{subject}” notification category is missing',
    detail:
      '{app} has not created this category yet, so its notifications cannot show.',
    okTitle: 'Notification categories created',
    subjectOkTitle: '“{subject}” notification category created',
  },
  'android.channel.low-importance': {
    title: 'Notifications arrive without a sound or pop-up',
    subjectTitle: '“{subject}” notifications arrive without a sound or pop-up',
    detail:
      'This category is set to silent, so new notifications stay in the shade.',
    okTitle: 'Notifications pop up',
    subjectOkTitle: '“{subject}” notifications pop up',
    fixLabel: 'Make them pop up',
  },
  'android.channel-group.blocked': {
    title: 'A group of notifications is switched off',
    subjectTitle: 'The “{subject}” notification group is switched off',
    detail: 'Every category in this group is hidden.',
    okTitle: 'Notification groups on',
    subjectOkTitle: 'The “{subject}” notification group is on',
    fixLabel: 'Turn on',
  },
  // Android: power
  'android.battery.restricted': {
    title: 'Battery setting stops {app} in the background',
    detail:
      'Battery use is set to Restricted. Android closes {app} and holds notifications until you open it.',
    okTitle: 'Battery use unrestricted',
    fixLabel: 'Set to Unrestricted',
  },
  'android.battery.optimized': {
    title: 'Battery saving can delay {app}',
    detail:
      'On this phone, optimized apps are often stopped in the background.',
    okTitle: 'Battery use unrestricted',
    fixLabel: 'Change battery use',
  },
  'android.battery.saver-on': {
    title: 'Battery Saver is on',
    detail: 'While it is on, notifications can arrive late.',
    okTitle: 'Battery Saver off',
    fixLabel: 'Open Battery Saver',
  },
  'android.standby.bucket': {
    title: 'Android rarely wakes {app}',
    detail:
      '{app} is in a low standby group, so notifications can arrive minutes late.',
    okTitle: 'Standby group active',
  },
  'android.hibernation.eligible': {
    title: 'Android may pause {app} when unused',
    detail:
      'If you do not open {app} for a few months, it stops getting notifications.',
    okTitle: 'Not paused when unused',
    fixLabel: 'Turn off pausing',
  },
  'android.data-saver.restricted': {
    title: 'Data Saver blocks {app} in the background',
    detail:
      '{app} cannot use mobile data in the background, so notifications wait for Wi-Fi.',
    okTitle: 'Background data allowed',
    fixLabel: 'Allow background data',
  },
  'android.process.killed': {
    title: '{app} keeps being closed in the background',
    detail:
      'Something on this phone keeps stopping the app. Usually it is a battery saver.',
    okTitle: 'Not closed in the background',
  },
  'android.boot.autostart-blocked': {
    title: '{app} may not start after a restart',
    detail:
      'The phone restarted and {app} was not allowed to start, so notifications wait until you open it.',
    okTitle: 'Starts after restart',
    fixLabel: 'Allow auto-start',
  },
  // Android: special access
  'android.exact-alarm.denied': {
    title: 'Alarms and reminders are not allowed',
    detail: 'Reminders from {app} can be late by several minutes.',
    okTitle: 'Alarms and reminders allowed',
    fixLabel: 'Allow',
  },
  'android.fsi.denied': {
    title: 'Full-screen alerts are not allowed',
    detail:
      'Calls and alarms from {app} show as a small notification instead of filling the screen.',
    okTitle: 'Full-screen alerts allowed',
    fixLabel: 'Allow',
  },
  'android.dnd.active': {
    title: 'Do Not Disturb is on',
    detail: 'Notifications arrive quietly until it ends.',
    okTitle: 'Do Not Disturb off',
    fixLabel: 'Open Do Not Disturb',
  },
  // Android: transport
  'android.gms.unavailable': {
    title: 'Google Play services are missing',
    detail:
      'Push notifications on Android need Google Play services. This phone does not have them.',
    okTitle: 'Google Play services ready',
  },
  'fcm.token.missing': {
    title: '{app} is not registered for push',
    detail:
      'The phone has no push address for {app}, so the server cannot reach it.',
    okTitle: 'Push token registered',
  },
  'fcm.priority.downgraded': {
    title: 'Some urgent pushes were sent as normal',
    detail:
      'Firebase lowered their priority, so they waited for the phone to wake up.',
    okTitle: 'Push priority kept',
  },
  // OEM
  'oem.autostart': {
    attestLabel: 'It\u2019s already on',
    title: 'Is {app} allowed to auto-start?',
    detail:
      'This phone can block apps from starting in the background, and apps cannot read that setting. Check it once.',
    okTitle: 'Auto-start allowed',
    fixLabel: 'Open auto-start',
  },
  'oem.background-activity': {
    attestLabel: 'It\u2019s already allowed',
    title: 'Is background activity allowed?',
    detail:
      'This phone can stop {app} in the background, and apps cannot read that setting. Check it once.',
    okTitle: 'Background activity allowed',
    fixLabel: 'Open settings',
  },
  'oem.app-launch': {
    attestLabel: 'It\u2019s already set',
    title: 'Is {app} set to manage manually?',
    detail:
      'Turn off automatic management and allow auto-launch, secondary launch and run in background.',
    okTitle: 'App launch allowed',
    fixLabel: 'Open app launch',
  },
  'oem.sleeping-apps': {
    attestLabel: 'It\u2019s not on the list',
    title: 'Is {app} on a sleeping apps list?',
    detail:
      'Samsung can put apps to sleep, and apps cannot read that list. Check it once.',
    okTitle: 'Not a sleeping app',
    fixLabel: 'Open sleeping apps',
  },
  'oem.battery': {
    attestLabel: 'It\u2019s already set',
    title: 'Check the battery setting for {app}',
    detail:
      'This phone has its own battery manager that can stop {app}. Set it to no restrictions.',
    okTitle: 'Battery manager allows {app}',
    fixLabel: 'Open battery settings',
  },
  'oem.miui.optimization-off': {
    title: 'MIUI optimization is off',
    detail: 'Some settings screens may not open the way they should.',
    okTitle: 'MIUI optimization on',
  },
  'oem.sony.stamina': {
    title: 'STAMINA mode can stop {app}',
    detail:
      'While STAMINA mode is on, background apps do not get notifications.',
    okTitle: 'STAMINA mode off',
    fixLabel: 'Open battery settings',
  },
  // iOS
  'ios.notifications.denied': {
    title: 'Notifications are turned off for {app}',
    detail:
      'iOS blocks every notification from {app} until you turn them on in Settings.',
    okTitle: 'Notifications allowed',
    fixLabel: 'Turn on',
  },
  'ios.notifications.not-determined': {
    title: '{app} has not asked to notify you yet',
    detail: 'Nothing can show until you allow notifications.',
    okTitle: 'Notifications allowed',
    fixLabel: 'Allow notifications',
  },
  'ios.notifications.provisional': {
    title: 'Notifications are delivered quietly',
    detail: 'They go to Notification Center without a sound or banner.',
    okTitle: 'Notifications delivered prominently',
    fixLabel: 'Turn on banners',
  },
  'ios.alerts.disabled': {
    title: 'Banners and alerts are off',
    detail: 'Notifications arrive but never pop up on screen.',
    okTitle: 'Banners on',
    fixLabel: 'Turn on',
  },
  'ios.alert-style.none': {
    title: 'Banners are off',
    detail:
      'Notifications wait in Notification Center but never appear while you use the phone.',
    okTitle: 'Banners on',
    fixLabel: 'Turn on banners',
  },
  'ios.sound.disabled': {
    title: 'Notification sounds are off',
    detail: 'New notifications arrive silently.',
    okTitle: 'Sounds on',
    fixLabel: 'Turn on',
  },
  'ios.badge.disabled': {
    title: 'Badges are off',
    detail: 'The app icon does not show how many notifications are waiting.',
    okTitle: 'Badges on',
    fixLabel: 'Turn on',
  },
  'ios.lockscreen.disabled': {
    title: 'Notifications are hidden on the Lock Screen',
    detail: 'You only see them after you unlock your phone.',
    okTitle: 'Lock Screen on',
    fixLabel: 'Turn on',
  },
  'ios.notification-center.disabled': {
    title: 'Notification Center is off for {app}',
    detail: 'Missed notifications disappear instead of waiting for you.',
    okTitle: 'Notification Center on',
    fixLabel: 'Turn on',
  },
  'ios.time-sensitive.disabled': {
    title: 'Time Sensitive is off',
    detail:
      'Important notifications from {app} will not break through Focus or your summary.',
    okTitle: 'Time Sensitive on',
    fixLabel: 'Turn on',
  },
  'ios.critical-alerts.disabled': {
    title: 'Critical alerts are off',
    detail:
      'Critical alerts from {app} will not sound when your phone is muted.',
    okTitle: 'Critical alerts on',
    fixLabel: 'Turn on',
  },
  'ios.scheduled-summary.enabled': {
    title: 'Notifications wait for your Scheduled Summary',
    detail: '{app} is in your summary, so notifications show up in batches.',
    okTitle: 'Delivered immediately',
    fixLabel: 'Deliver immediately',
  },
  'ios.background-refresh.disabled': {
    title: 'Background App Refresh is off',
    detail:
      '{app} cannot update in the background, so some notifications may be empty or late.',
    okTitle: 'Background App Refresh on',
    fixLabel: 'Turn on',
  },
  'ios.low-power-mode.on': {
    title: 'Low Power Mode is on',
    detail: 'Background updates are paused until it ends.',
    okTitle: 'Low Power Mode off',
  },
  'ios.focus.active': {
    title: 'A Focus is on',
    detail: 'Notifications stay silent until the Focus ends.',
    okTitle: 'No Focus active',
  },
  'apns.registration.missing': {
    title: '{app} is not registered for push',
    detail:
      'iOS has not given {app} a push address, so the server cannot reach this phone.',
    okTitle: 'Push token registered',
  },
  'device.info': { title: 'About this phone', okTitle: 'About this phone' },
};

export const EN: HealthStrings = {
  locale: 'en',
  title: 'Notification health',
  back: 'Back',
  sections: {
    critical: 'Blocks notifications',
    high: 'Often drops notifications',
    medium: 'Can delay notifications',
    low: 'Small things',
    unknown: 'Only you can check these',
    ok: 'Passed',
    info: 'About this phone',
    notApplicable: 'Not needed for this app',
  },
  profileNoun: {
    'chat': 'Messages',
    'calling': 'Calls',
    'alarm': 'Alarms',
    'delivery-orders': 'Order updates',
    'reminders': 'Reminders',
    'marketing': 'Notifications',
    'default': 'Notifications',
  },
  profileName: {
    'chat': 'chat messages',
    'calling': 'calls',
    'alarm': 'alarms',
    'delivery-orders': 'order updates',
    'reminders': 'reminders',
    'marketing': 'news and offers',
    'custom': 'this app',
  },
  tunedFor: 'Tuned for',
  headline: {
    blocking: '{noun} may not arrive',
    delaying: 'Some {nounLower} may arrive late',
    unknownOnly: 'Notifications are set up well',
    allGood: 'Everything checks out',
    notChecked: 'Couldn’t check this phone',
    fixing: 'Fixing, one step at a time',
    loading: 'Checking your notifications…',
  },
  summary: {
    toFix: 'to fix',
    toConfirm: 'to confirm',
    score: 'score',
    passed: '{passed} of {total} checks passed.',
    needChange: '{count} settings need a change.',
    needChangeOne: '1 setting needs a change.',
    onlyYou: '{count} can only be checked by you.',
    onlyYouOne: 'One can only be checked by you.',
    allGoodTail: 'Notifications from {app} will arrive on time.',
    notCheckedBody:
      'This version of {app} can’t run the checks. Update {app}, then check again.',
    notCheckedShort: 'not checked',
    fixingTail: '{fixed} fixed so far. {left} left to fix.',
    loadingBody: 'This takes a second. Nothing changes on your phone.',
    a11yRing:
      '{problems} to fix, {unknown} to confirm, {passed} of {total} checks passed',
  },
  meta: {
    checkedNow: 'Checked just now',
    checkedAgo: 'Checked {minutes} min ago',
    checking: 'Checking…',
    recheck: 'Check again',
  },
  source: {
    certain: 'Checked by the system',
    likely: 'Checked by the system, may vary by phone',
    heuristic: 'Best guess from app history',
    userAttested: 'You confirmed this',
    probe: 'Checked by a deeper probe',
    unknown: 'Can’t be read by apps',
    dataset: 'From the phone settings guide',
  },
  fix: {
    defaultLabel: 'Fix',
    showHow: 'Show me how',
    opening: 'Opening Settings…',
    away: 'Waiting for you in Settings',
    checking: 'Checking again…',
    checkingTail: 'Back from Settings',
    fixed: 'Fixed.',
    fixedTail: 'This setting is right now.',
    still: 'Not changed yet.',
    stillTail: 'These steps take about 20 seconds.',
    askTitle: 'Did you change it?',
    askYes: 'Yes, it’s done',
    askNo: 'Not yet',
    attestOk: 'It’s fine',
    noScreen:
      'This phone has no direct link to this setting. Follow these steps.',
    failed: 'Settings didn’t open.',
    tryAgain: 'Try again',
    openSettings: 'Open Settings',
    didIt: 'I did it',
    welcomeBack: 'Welcome back.',
    welcomeBackBody: 'Checking what changed in Settings…',
    needsFlag: 'This fix is turned off in this app.',
    noSetting: 'There’s no setting for this. It clears as you use {app}.',
  },
  steps: {
    title: 'How to fix it',
    subtitle: 'A few quick steps in Settings.',
    subtitleMaker: 'A few quick steps in {maker} Settings.',
    disclaimer: 'Your screens may look a little different.',
    disclaimerRom:
      'Written for {rom}. Your screens may look a little different.',
    moreHelp: 'More help',
    a11yOpensBrowser: 'Opens in your browser',
    close: 'Close',
    a11yStep: 'Step {n} of {total}',
  },
  list: {
    passedRows: '{count} checks passed',
    show: 'Show',
    hide: 'Hide',
    details: 'Details',
    notApplicableRows: '{count} checks not needed',
  },
  footer: {
    share: 'Share report',
    dev: 'Developer view',
    privacy: 'Checks run on this phone only. Nothing is sent anywhere.',
  },
  dev: {
    title: 'Developer details',
    subtitle: 'Raw evidence behind each check.',
    severity: 'Severity',
    baseSeverity: 'Base severity',
    status: 'Status',
    confidence: 'Confidence',
    source: 'Source',
    fixPath: 'Fix path',
    none: 'none',
    report: 'Report',
    shareJson: 'Share full JSON report',
    close: 'Close',
  },
  error: {
    title: 'The check didn’t finish',
    body: '{message}',
    nativeMissing:
      'The native module is not linked in this build. Rebuild the app after installing react-native-push-doctor.',
    retry: 'Try again',
    copy: 'Share error details',
  },
  empty: {
    title: 'Nothing to check',
    body: 'No checks ran on this phone. Adjust the include or exclude options.',
  },
  announce: {
    fixed: '{title}: fixed',
    still: '{title}: not changed yet',
    checking: 'Checking again',
  },
  device: {
    phone: 'Phone',
    os: 'System',
    skin: 'Skin',
    dataset: 'Settings guide',
    profile: 'Profile',
    library: 'Library',
  },
  items: EN_ITEMS,
};

function mergeDeep<T>(base: T, patch: DeepPartial<T> | undefined): T {
  if (!patch) {
    return base;
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (v === undefined) {
      continue;
    }
    const cur = out[k];
    if (
      v &&
      typeof v === 'object' &&
      cur &&
      typeof cur === 'object' &&
      !Array.isArray(v)
    ) {
      out[k] = mergeDeep(cur, v as DeepPartial<typeof cur>);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

/**
 * Build a strings pack: English defaults <- language pack <- app overrides.
 * Example: mergeStrings(myArabicPack, { title: 'Delivery health' }).
 */
export function mergeStrings(
  ...packs: (DeepPartial<HealthStrings> | undefined)[]
): HealthStrings {
  return packs.reduce<HealthStrings>((acc, p) => mergeDeep(acc, p), EN);
}

/** Replace {key} placeholders. Unknown keys stay as written. */
export function fmt(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m
  );
}
