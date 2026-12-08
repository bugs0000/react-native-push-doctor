/**
 * Generic AOSP candidates. Appended after the maker's OEM candidates for
 * every device. Ids of the lead's seed (v0) are kept so core code can
 * reference them.
 */
import { act, cand, page, src, str } from './h.mjs';

const S = (anchor) => page('ANDROID_SETTINGS', undefined, anchor);

export const AOSP = [
  cand({
    id: 'aosp.battery-usage-detail.view-advanced',
    purpose: 'battery-usage-detail',
    intent: act('android.settings.VIEW_ADVANCED_POWER_USAGE_DETAIL', {
      data: 'package:{package}',
    }),
    opensFor: 'app',
    minSdk: 31,
    sources: [
      src(
        'XX_BATT',
        'android.settings.VIEW_ADVANCED_POWER_USAGE_DETAIL',
        'XXPermissions: exists in Android 10 source but only works from Android 12.'
      ),
      page(
        'NF_ISSUE_1061',
        'Android 14+ Unrestricted / Optimized / Restricted: the right page to fix "Restricted".'
      ),
    ],
    notes:
      'Per-app battery page (Unrestricted / Optimized / Restricted; "Allow background usage" on Android 14+). Not a public Settings constant; hidden action string.',
  }),
  cand({
    id: 'aosp.background-activity.view-advanced',
    purpose: 'background-activity',
    intent: act('android.settings.VIEW_ADVANCED_POWER_USAGE_DETAIL', {
      data: 'package:{package}',
    }),
    opensFor: 'app',
    minSdk: 31,
    sources: [
      src(
        'XX_BATT',
        'android.settings.VIEW_ADVANCED_POWER_USAGE_DETAIL'
      ),
      src('DKMA_google', 'Background restrictions'),
    ],
    notes:
      'Stock Android equivalent of OEM "allow background activity": set the app to Unrestricted.',
  }),
  cand({
    id: 'aosp.battery-optimization.request',
    purpose: 'battery-optimization',
    intent: act('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', {
      data: 'package:{package}',
    }),
    opensFor: 'app',
    transparent: true,
    minSdk: 23,
    requires: 'batteryExemptionRequest',
    sources: [
      S('ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'),
      page(
        'ANDROID_DOZE',
        'Play policy: only for listed core use cases; needs REQUEST_IGNORE_BATTERY_OPTIMIZATIONS in the manifest.',
        'exemption-cases'
      ),
      src(
        'XX_BATT',
        'Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'
      ),
    ],
    knownFailures: [
      {
        error: 'opens-and-closes',
        note: 'When already exempt the dialog opens and closes at once (except HyperOS). Skip it when isIgnoringBatteryOptimizations() is true.',
      },
    ],
    notes:
      'Play-policy restricted. Only launched when the config plugin flag batteryExemptionRequest is ON.',
  }),
  cand({
    id: 'aosp.battery-optimization.list',
    purpose: 'battery-optimization',
    intent: act('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS'),
    opensFor: 'list',
    minSdk: 23,
    sources: [
      S('ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS'),
      src(
        'XX_BATT',
        'Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS'
      ),
      page(
        'ANDROID_DOZE',
        'Any app may open this list without the restricted permission.'
      ),
    ],
    notes: 'User must switch the filter to "All apps" and pick the app.',
  }),
  cand({
    id: 'aosp.power-saver.settings',
    purpose: 'power-saver',
    intent: act('android.settings.BATTERY_SAVER_SETTINGS'),
    opensFor: 'home',
    minSdk: 22,
    sources: [S('ACTION_BATTERY_SAVER_SETTINGS')],
  }),
  cand({
    id: 'aosp.battery.power-usage-summary',
    purpose: 'battery',
    intent: act('android.intent.action.POWER_USAGE_SUMMARY'),
    opensFor: 'home',
    sources: [page('ANDROID_INTENT', undefined, 'ACTION_POWER_USAGE_SUMMARY')],
    notes: 'Global battery screen. Fallback for every OEM "battery" purpose.',
  }),
  cand({
    id: 'aosp.notifications.app',
    purpose: 'notifications',
    intent: act('android.settings.APP_NOTIFICATION_SETTINGS', {
      extras: [str('android.provider.extra.APP_PACKAGE', '{package}')],
    }),
    opensFor: 'app',
    minSdk: 26,
    sources: [
      S('ACTION_APP_NOTIFICATION_SETTINGS'),
      src(
        'XX_NOTIF',
        'Settings.ACTION_APP_NOTIFICATION_SETTINGS'
      ),
    ],
  }),
  cand({
    id: 'aosp.notifications.app-legacy',
    purpose: 'notifications',
    intent: act('android.settings.APP_NOTIFICATION_SETTINGS', {
      extras: [str('app_package', '{package}')],
    }),
    opensFor: 'app',
    minSdk: 21,
    maxSdk: 25,
    sources: [
      src(
        'XX_NOTIF',
        'context.getPackageName',
        'Android 5-7 form; XXPermissions also sends app_uid (int), which the runtime adds itself.'
      ),
    ],
    notes:
      'Pre-Oreo extras. The runtime should also add "app_uid" = applicationInfo.uid.',
  }),
  cand({
    id: 'aosp.notifications.all-apps',
    purpose: 'notifications',
    intent: act('android.settings.ALL_APPS_NOTIFICATION_SETTINGS'),
    opensFor: 'list',
    minSdk: 33,
    sources: [
      S('ACTION_ALL_APPS_NOTIFICATION_SETTINGS'),
      src(
        'XX_NOTIF',
        'Settings.ACTION_ALL_APPS_NOTIFICATION_SETTINGS'
      ),
    ],
  }),
  cand({
    id: 'aosp.channel-notifications.channel',
    purpose: 'channel-notifications',
    intent: act('android.settings.CHANNEL_NOTIFICATION_SETTINGS', {
      extras: [
        str('android.provider.extra.APP_PACKAGE', '{package}'),
        str('android.provider.extra.CHANNEL_ID', '{channelId}'),
      ],
    }),
    opensFor: 'app',
    minSdk: 26,
    sources: [
      S('ACTION_CHANNEL_NOTIFICATION_SETTINGS'),
      src(
        'XX_NOTIF',
        'Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS'
      ),
    ],
    notes:
      'Channel settings are immutable from code: the fix is this page (or a new channel id).',
  }),
  cand({
    id: 'aosp.full-screen-intent.manage',
    purpose: 'full-screen-intent',
    intent: act('android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT', {
      data: 'package:{package}',
    }),
    opensFor: 'app',
    minSdk: 34,
    requires: 'fullScreenIntent',
    sources: [
      S('ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT'),
      page('ANDROID_14_FSI'),
      src(
        'XX_FSI',
        'Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT'
      ),
    ],
    notes:
      'MIUI/HyperOS: if this fails, go to Settings root, not the app notification page (XXPermissions).',
  }),
  cand({
    id: 'aosp.exact-alarm.request',
    purpose: 'exact-alarm',
    intent: act('android.settings.REQUEST_SCHEDULE_EXACT_ALARM', {
      data: 'package:{package}',
    }),
    opensFor: 'app',
    minSdk: 31,
    requires: 'exactAlarm',
    sources: [
      S('ACTION_REQUEST_SCHEDULE_EXACT_ALARM'),
      page('ANDROID_EXACT_ALARM'),
      src(
        'XX_ALARM',
        'Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM'
      ),
    ],
  }),
  cand({
    id: 'aosp.exact-alarm.request-list',
    purpose: 'exact-alarm',
    intent: act('android.settings.REQUEST_SCHEDULE_EXACT_ALARM'),
    opensFor: 'list',
    minSdk: 31,
    requires: 'exactAlarm',
    sources: [
      src(
        'XX_ALARM',
        'Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM',
        'XXPermissions retries without the package: URI.'
      ),
    ],
  }),
  cand({
    id: 'aosp.dnd.priority',
    purpose: 'dnd',
    intent: act('android.settings.ZEN_MODE_PRIORITY_SETTINGS'),
    opensFor: 'home',
    minSdk: 26,
    sources: [S('ACTION_ZEN_MODE_PRIORITY_SETTINGS')],
  }),
  cand({
    id: 'aosp.dnd.policy-access-detail',
    purpose: 'dnd',
    intent: act('android.settings.NOTIFICATION_POLICY_ACCESS_DETAIL_SETTINGS', {
      data: 'package:{package}',
    }),
    opensFor: 'app',
    minSdk: 29,
    sources: [
      S('ACTION_NOTIFICATION_POLICY_ACCESS_DETAIL_SETTINGS'),
      src(
        'XX_DND',
        'android.settings.NOTIFICATION_POLICY_ACCESS_DETAIL_SETTINGS'
      ),
    ],
    knownFailures: [
      {
        error: 'ActivityNotFoundException',
        note: 'XXPermissions skips it on EMUI, MagicOS and HarmonyOS (Honor Play5 MagicOS 4.0, nova 8 EMUI 11).',
      },
    ],
    notes: 'DND access for this app. Not on Huawei/Honor ROMs.',
  }),
  cand({
    id: 'aosp.dnd.policy-access',
    purpose: 'dnd',
    intent: act('android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS'),
    opensFor: 'list',
    minSdk: 23,
    sources: [S('ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS')],
  }),
  cand({
    id: 'aosp.data-saver.app',
    purpose: 'data-saver',
    intent: act(
      'android.settings.IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS',
      { data: 'package:{package}' }
    ),
    opensFor: 'app',
    minSdk: 24,
    sources: [
      S('ACTION_IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS'),
      page('ANDROID_DATA_SAVER'),
    ],
  }),
  cand({
    id: 'aosp.unused-app-restrictions.auto-revoke',
    purpose: 'unused-app-restrictions',
    intent: act('android.intent.action.AUTO_REVOKE_PERMISSIONS', {
      data: 'package:{package}',
    }),
    opensFor: 'app',
    minSdk: 30,
    sources: [
      page(
        'ANDROIDX_UNUSED',
        'IntentCompat.createManageUnusedAppRestrictionsIntent uses this action on API 30+ (Play-services backport below).',
        'createManageUnusedAppRestrictionsIntent(android.content.Context,java.lang.String)'
      ),
    ],
    notes:
      'Prefer IntentCompat.createManageUnusedAppRestrictionsIntent at runtime; this entry is the API 30+ form.',
  }),
  cand({
    id: 'aosp.app-details.package',
    purpose: 'app-details',
    intent: act('android.settings.APPLICATION_DETAILS_SETTINGS', {
      data: 'package:{package}',
    }),
    opensFor: 'app',
    sources: [
      S('ACTION_APPLICATION_DETAILS_SETTINGS'),
      src(
        'XX_PAGE',
        'Settings.ACTION_APPLICATION_DETAILS_SETTINGS'
      ),
    ],
    notes:
      'Universal last-but-three fallback (XXPermissions chain: app details -> manage applications -> application settings -> settings).',
  }),
  cand({
    id: 'aosp.settings.manage-applications',
    purpose: 'settings',
    intent: act('android.settings.MANAGE_APPLICATIONS_SETTINGS'),
    opensFor: 'list',
    sources: [
      S('ACTION_MANAGE_APPLICATIONS_SETTINGS'),
      src(
        'XX_PAGE',
        'Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS'
      ),
    ],
  }),
  cand({
    id: 'aosp.settings.application',
    purpose: 'settings',
    intent: act('android.settings.APPLICATION_SETTINGS'),
    opensFor: 'list',
    sources: [
      S('ACTION_APPLICATION_SETTINGS'),
      src(
        'XX_PAGE',
        'Settings.ACTION_APPLICATION_SETTINGS'
      ),
    ],
  }),
  cand({
    id: 'aosp.settings.root',
    purpose: 'settings',
    intent: act('android.settings.SETTINGS'),
    opensFor: 'home',
    sources: [
      S('ACTION_SETTINGS'),
      src('XX_PAGE', 'Settings.ACTION_SETTINGS'),
    ],
    notes:
      'Always resolves: the user always lands somewhere (XXPermissions rule).',
  }),
];
