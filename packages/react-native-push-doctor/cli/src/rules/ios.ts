/** iOS push configuration rules (entitlements, Info.plist, Firebase plist, NSE). */
import { plistKeyLine } from '../project/plist';
import type { Finding } from '../types';
import type { RuleDef } from './define';
import { severityFor, type CheckContext } from './context';

type R = RuleDef<CheckContext>;

const PUSH_LIBS = [
  '@react-native-firebase/messaging',
  'expo-notifications',
  'react-native-onesignal',
  'react-native-notify-kit',
  '@notifee/react-native',
  'react-native-notifications',
  '@react-native-community/push-notification-ios',
];
const usesRemotePush = (ctx: CheckContext) =>
  PUSH_LIBS.some((d) => ctx.project.hasDep(d) && d !== '@notifee/react-native');

/** Entitlements as the build would see them: ios/ file, else Expo ios.entitlements (+ expo-notifications plugin). */
function entitlements(ctx: CheckContext):
  | {
      data: Record<string, unknown>;
      file?: string;
      raw?: string;
      confidence: 'high' | 'medium' | 'low';
    }
  | undefined {
  const ios = ctx.project.ios;
  if (ios.present) {
    return ios.appEntitlements
      ? {
          data: ios.appEntitlements.data as Record<string, unknown>,
          file: ios.appEntitlements.file,
          raw: ios.appEntitlements.raw,
          confidence: 'high',
        }
      : { data: {}, confidence: 'medium' };
  }
  const expo = ctx.project.expo;
  if (!expo) return undefined;
  const data: Record<string, unknown> = {
    ...((expo.config.ios?.entitlements as Record<string, unknown>) ?? {}),
  };
  // expo-notifications' config plugin writes aps-environment during prebuild.
  if (ctx.project.hasDep('expo-notifications') && !data['aps-environment']) {
    const props = expo.pluginProps['expo-notifications'] as
      { mode?: string } | undefined;
    data['aps-environment'] = props?.mode ?? 'development';
  }
  return {
    data,
    file: expo.file,
    confidence: expo.source === 'unevaluated' ? 'low' : 'medium',
  };
}

function infoPlist(ctx: CheckContext):
  | {
      data: Record<string, unknown>;
      file?: string;
      raw?: string;
      confidence: 'high' | 'medium' | 'low';
    }
  | undefined {
  const ios = ctx.project.ios;
  if (ios.present) {
    return ios.appInfoPlist
      ? {
          data: ios.appInfoPlist.data as Record<string, unknown>,
          file: ios.appInfoPlist.file,
          raw: ios.appInfoPlist.raw,
          confidence: 'high',
        }
      : undefined;
  }
  const expo = ctx.project.expo;
  if (!expo) return undefined;
  return {
    data: {
      ...((expo.config.ios?.infoPlist as Record<string, unknown>) ?? {}),
    },
    file: expo.file,
    confidence: expo.source === 'unevaluated' ? 'low' : 'medium',
  };
}

export const apsEnvironment: R = {
  id: 'plist.aps-environment-missing',
  title: 'Push Notifications capability (aps-environment) missing',
  category: 'ios',
  platform: 'ios',
  scope: 'project',
  defaultSeverity: 'high',
  sourceKeys: ['ios-aps-environment'],
  description:
    'Without the `aps-environment` entitlement (Push Notifications capability) iOS never issues an APNs device token, so `registerForRemoteNotifications` fails and FCM/Expo tokens cannot be created.',
  fixHint:
    'Add the Push Notifications capability in Xcode (Signing & Capabilities), which writes aps-environment to the .entitlements file.',
  tags: ['no valid aps-environment entitlement string found for application'],
  check(ctx) {
    if (!usesRemotePush(ctx)) return [];
    const e = entitlements(ctx);
    if (!e || e.data['aps-environment']) return [];
    return [
      {
        ruleId: apsEnvironment.id,
        severity: 'high',
        confidence: e.confidence,
        subject: 'aps-environment',
        message: `A push library is a dependency but ${e.file ?? 'the app'} has no aps-environment entitlement; iOS will report "no valid aps-environment entitlement string found for application".`,
        location: e.file ? { file: e.file } : undefined,
      },
    ];
  },
};

export const bgModeRemote: R = {
  id: 'plist.remote-notification-mode-missing',
  title: 'UIBackgroundModes lacks remote-notification',
  category: 'ios',
  platform: 'ios',
  scope: 'project',
  defaultSeverity: 'medium',
  sourceKeys: ['apns-bg-updates'],
  description:
    'Background (content-available) pushes and data-only FCM messages only wake the app when `UIBackgroundModes` contains `remote-notification`. Without it, `setBackgroundMessageHandler` / background tasks never run on iOS.',
  fixHint:
    'Enable Background Modes > Remote notifications in Xcode (Expo: ios.infoPlist.UIBackgroundModes: ["remote-notification"]).',
  tags: [
    'setBackgroundMessageHandler not called iOS',
    'content-available not working',
  ],
  check(ctx) {
    const wantsBg =
      ctx.project.hasDep('@react-native-firebase/messaging') ||
      ctx.project.hasDep('react-native-notify-kit') ||
      (ctx.project.hasDep('expo-notifications') &&
        ctx.project.hasDep('expo-task-manager'));
    if (!wantsBg) return [];
    const p = infoPlist(ctx);
    if (!p) return [];
    const modes = Array.isArray(p.data.UIBackgroundModes)
      ? (p.data.UIBackgroundModes as unknown[])
      : [];
    if (modes.includes('remote-notification')) return [];
    if (ctx.project.kind === 'expo-managed') {
      const props = ctx.project.expo?.pluginProps['expo-notifications'] as
        { enableBackgroundRemoteNotifications?: boolean } | undefined;
      if (props?.enableBackgroundRemoteNotifications) return [];
    }
    return [
      {
        ruleId: bgModeRemote.id,
        severity: 'medium',
        confidence: p.confidence,
        subject: 'UIBackgroundModes',
        message: `${p.file ?? 'Info.plist'} has no UIBackgroundModes "remote-notification"; background/data-only pushes will not wake the app.`,
        location: p.file
          ? {
              file: p.file,
              line: p.raw
                ? plistKeyLine(p.raw, 'UIBackgroundModes')
                : undefined,
            }
          : undefined,
      },
    ];
  },
};

export const googleServiceInfo: R = {
  id: 'config.google-service-info-plist-missing',
  title: 'GoogleService-Info.plist missing',
  category: 'ios',
  platform: 'ios',
  scope: 'project',
  defaultSeverity: 'high',
  sourceKeys: ['fcm-ios-setup'],
  description:
    '@react-native-firebase on iOS needs `GoogleService-Info.plist` in the app target (Expo: `ios.googleServicesFile`). Without it Firebase fails to configure and no FCM token is issued.',
  fixHint:
    'Download GoogleService-Info.plist from the Firebase console and add it to the app target.',
  check(ctx) {
    if (!(
      ctx.project.hasDep('@react-native-firebase/messaging') ||
      ctx.project.hasDep('@react-native-firebase/app')
    ))
      return [];
    if (ctx.project.ios.googleServiceInfoPlist) return [];
    if (!ctx.project.ios.present && !ctx.project.expo) return [];
    return [
      {
        ruleId: googleServiceInfo.id,
        severity: 'high',
        confidence: ctx.project.ios.present ? 'high' : 'medium',
        subject: 'GoogleService-Info.plist',
        message:
          '@react-native-firebase is a dependency but GoogleService-Info.plist was not found.',
        location:
          ctx.project.expo?.file && !ctx.project.ios.present
            ? { file: ctx.project.expo.file }
            : undefined,
      },
    ];
  },
};

export const timeSensitive: R = {
  id: 'plist.time-sensitive-entitlement-missing',
  title: 'Time Sensitive Notifications entitlement missing',
  category: 'ios',
  platform: 'ios',
  scope: 'project',
  defaultSeverity: 'info',
  profileSeverity: {
    'calling': 'low',
    'alarm': 'low',
    'delivery-orders': 'low',
    'reminders': 'low',
  },
  sourceKeys: ['ios-time-sensitive-key', 'apns-payload'],
  description:
    'Notifications with `interruption-level: time-sensitive` break through Focus only when the app has the `com.apple.developer.usernotifications.time-sensitive` entitlement (Time Sensitive Notifications capability).',
  fixHint:
    'Add the Time Sensitive Notifications capability in Xcode (Expo: ios.entitlements).',
  check(ctx) {
    if (!usesRemotePush(ctx)) return [];
    if (
      !ctx.profiles.some(
        (p) =>
          p === 'calling' ||
          p === 'alarm' ||
          p === 'delivery-orders' ||
          p === 'reminders'
      )
    )
      return [];
    const e = entitlements(ctx);
    if (!e || e.data['com.apple.developer.usernotifications.time-sensitive'])
      return [];
    return [
      {
        ruleId: timeSensitive.id,
        severity: severityFor(timeSensitive, ctx.profiles),
        confidence: e.confidence,
        subject: 'com.apple.developer.usernotifications.time-sensitive',
        message: `Profile ${ctx.profiles.join(', ')} usually needs time-sensitive alerts to pass Focus, but the entitlement is missing.`,
        location: e.file ? { file: e.file } : undefined,
      },
    ];
  },
};

export const criticalAlerts: R = {
  id: 'plist.critical-alerts-entitlement',
  title: 'Critical Alerts entitlement must be requested from Apple',
  category: 'ios',
  platform: 'ios',
  scope: 'project',
  defaultSeverity: 'medium',
  profileSeverity: { alarm: 'info' },
  sourceKeys: ['ios-critical-key'],
  description:
    'The `com.apple.developer.usernotifications.critical-alerts` entitlement is requested from Apple through a request form (https://developer.apple.com/contact/request/notifications-critical-alerts-entitlement/). Until Apple grants it, your provisioning profile does not include it and signing with the entitlement fails.',
  fixHint:
    'Request the entitlement at https://developer.apple.com/contact/request/notifications-critical-alerts-entitlement/ before shipping, or remove it.',
  check(ctx) {
    const e = entitlements(ctx);
    if (!e || !e.data['com.apple.developer.usernotifications.critical-alerts'])
      return [];
    return [
      {
        ruleId: criticalAlerts.id,
        severity: severityFor(criticalAlerts, ctx.profiles),
        confidence: e.confidence,
        subject: 'com.apple.developer.usernotifications.critical-alerts',
        message:
          'The Critical Alerts entitlement is set; it only works once Apple has granted your entitlement request.',
        location: e.file
          ? {
              file: e.file,
              line: e.raw
                ? plistKeyLine(
                    e.raw,
                    'com.apple.developer.usernotifications.critical-alerts'
                  )
                : undefined,
            }
          : undefined,
      },
    ];
  },
};

export const nseMissing: R = {
  id: 'config.ios-nse-missing',
  title: 'No Notification Service Extension',
  category: 'ios',
  platform: 'ios',
  scope: 'project',
  defaultSeverity: 'info',
  profileSeverity: { marketing: 'low', chat: 'low' },
  sourceKeys: ['nse'],
  description:
    'Images in notifications, decryption and delivery receipts on iOS need a Notification Service Extension, which only runs when the payload has `mutable-content: 1` and an alert.',
  fixHint:
    'Add a Notification Service Extension target (react-native-notify-kit `init-nse`, Firebase, or your own).',
  check(ctx) {
    if (
      !ctx.project.ios.present ||
      !usesRemotePush(ctx) ||
      ctx.project.ios.nseTargets.length
    )
      return [];
    if (!ctx.profiles.some((p) => p === 'marketing' || p === 'chat')) return [];
    return [
      {
        ruleId: nseMissing.id,
        severity: severityFor(nseMissing, ctx.profiles),
        confidence: 'medium',
        subject: 'NotificationServiceExtension',
        message:
          'No Notification Service Extension target was found; rich images and iOS delivery receipts will not work.',
      },
    ];
  },
};

export const iosRules: R[] = [
  apsEnvironment,
  bgModeRemote,
  googleServiceInfo,
  timeSensitive,
  criticalAlerts,
  nseMissing,
];

export type { Finding };
