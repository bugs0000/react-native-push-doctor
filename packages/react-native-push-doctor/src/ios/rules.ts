/**
 * iOS rules: raw snapshot -> DiagnosisItems. Pure.
 */
import type { DiagnosisItem, FixAction, Status } from '../contract';
import { makeItem, type RuleContext } from '../items';
import { reason, val } from '../probe';
import { SRC } from '../sources';
import { IOS_AUTH, IOS_BG_REFRESH, type IosSnapshot } from './snapshot';

const P = 'ios' as const;

const openNotificationSettings: FixAction = {
  kind: 'open-settings',
  purpose: 'notifications',
  label: 'Open notification settings',
  candidates: ['ios:notification-settings', 'ios:app-settings'],
};
const openAppSettings: FixAction = {
  kind: 'open-settings',
  purpose: 'app-details',
  label: 'Open app settings',
  candidates: ['ios:app-settings'],
};

export interface IosRuleInput extends RuleContext {
  snap: IosSnapshot;
}

/** UNNotificationSetting: 2 enabled, 1 disabled, 0 notSupported. */
function settingStatus(v: number | undefined): Status {
  if (v === undefined) {
    return 'unknown';
  }
  if (v === 0) {
    return 'not_applicable';
  }
  return v === 1 ? 'problem' : 'ok';
}

export function iosItems(input: IosRuleInput): DiagnosisItem[] {
  const { snap, options } = input;
  const s = val(snap.settings);
  const items: DiagnosisItem[] = [];
  const auth = s?.authorizationStatus;
  const authName =
    auth !== undefined
      ? (IOS_AUTH[auth as keyof typeof IOS_AUTH] ?? String(auth))
      : null;
  const authorized = auth === 2 || auth === 3 || auth === 4;
  const evidence = {
    authorizationStatus: authName,
    probe: reason(snap.settings),
  };

  items.push(
    makeItem({
      id: 'ios.notifications.denied',
      title:
        auth === 1 ? 'Notifications are turned off' : 'Notification permission',
      detail:
        auth === 1
          ? 'The user denied notifications. iOS will not ask again: only Settings can turn them back on.'
          : 'Notifications are not denied.',
      status: auth === undefined ? 'unknown' : auth === 1 ? 'problem' : 'ok',
      confidence: 'certain',
      source: SRC.authorizationStatus,
      evidence,
      platform: P,
      category: 'notifications',
      fix: openNotificationSettings,
    })
  );
  items.push(
    makeItem({
      id: 'ios.notifications.not-determined',
      title:
        auth === 0
          ? 'Notification permission not asked yet'
          : 'Notification prompt',
      detail:
        auth === 0
          ? 'The app has not asked for notification permission yet, so nothing can be shown.'
          : 'The permission prompt has been answered.',
      status: auth === undefined ? 'unknown' : auth === 0 ? 'problem' : 'ok',
      confidence: 'certain',
      source: SRC.authorizationStatus,
      evidence,
      platform: P,
      category: 'notifications',
      fix: {
        kind: 'request-permission',
        permission: 'ios.notifications',
        label: 'Allow notifications',
        purpose: 'notifications',
      },
    })
  );
  items.push(
    makeItem({
      id: 'ios.notifications.provisional',
      title:
        auth === 3
          ? 'Notifications are delivered quietly'
          : 'Provisional authorization',
      detail:
        auth === 3
          ? 'Provisional authorization: notifications go straight to Notification Center without sound or banner until the user chooses "Keep".'
          : 'Not provisional.',
      status: auth === undefined ? 'unknown' : auth === 3 ? 'problem' : 'ok',
      confidence: 'certain',
      source: SRC.authorizationStatus,
      evidence,
      platform: P,
      category: 'notifications',
      fix: {
        kind: 'request-permission',
        permission: 'ios.notifications',
        label: 'Allow prominent notifications',
        purpose: 'notifications',
      },
    })
  );

  const perSetting: {
    id: string;
    key:
      | 'alertSetting'
      | 'soundSetting'
      | 'badgeSetting'
      | 'lockScreenSetting'
      | 'notificationCenterSetting';
    src: (typeof SRC)[keyof typeof SRC];
    off: string;
    on: string;
  }[] = [
    {
      id: 'ios.alerts.disabled',
      key: 'alertSetting',
      src: SRC.alertSetting,
      off: 'Banners and alerts are off: notifications arrive without appearing on screen.',
      on: 'Alerts are on.',
    },
    {
      id: 'ios.sound.disabled',
      key: 'soundSetting',
      src: SRC.soundSetting,
      off: 'Notification sounds are off for this app.',
      on: 'Sounds are on.',
    },
    {
      id: 'ios.badge.disabled',
      key: 'badgeSetting',
      src: SRC.badgeSetting,
      off: 'App icon badges are off.',
      on: 'Badges are on.',
    },
    {
      id: 'ios.lockscreen.disabled',
      key: 'lockScreenSetting',
      src: SRC.lockScreenSetting,
      off: 'Notifications are hidden on the Lock Screen.',
      on: 'Shown on the Lock Screen.',
    },
    {
      id: 'ios.notification-center.disabled',
      key: 'notificationCenterSetting',
      src: SRC.notificationCenterSetting,
      off: 'Notifications are not kept in Notification Center.',
      on: 'Kept in Notification Center.',
    },
  ];
  for (const p of perSetting) {
    const v = s?.[p.key];
    const st = authorized ? settingStatus(v) : 'not_applicable';
    items.push(
      makeItem({
        id: p.id,
        title:
          st === 'problem'
            ? p.off.split(':')[0]!.replace(/\.$/, '')
            : p.on.replace(/\.$/, ''),
        detail: st === 'problem' ? p.off : p.on,
        status: st,
        confidence: 'certain',
        source: p.src,
        evidence: { value: v ?? null, authorizationStatus: authName },
        platform: P,
        category: 'notifications',
        fix: openNotificationSettings,
      })
    );
  }

  // UNAlertStyle: 0 none, 1 banner, 2 alert. "Banners" unticked in Settings
  // keeps the notification in Notification Center / Lock Screen but never
  // shows it on screen: a common "I never see it" cause.
  const style = s?.alertStyle;
  const alertsOff = s?.alertSetting === 1;
  const styleNone = authorized && !alertsOff && style === 0;
  items.push(
    makeItem({
      id: 'ios.alert-style.none',
      title: styleNone ? 'Banners are off' : 'Banner style',
      detail: styleNone
        ? 'The alert style is "None": notifications go to Notification Center and the Lock Screen but never appear as a banner while the phone is in use. Turn on Banners in the app’s notification settings.'
        : style === undefined
          ? 'The banner style could not be read.'
          : 'Notifications appear as banners or alerts.',
      status:
        !authorized || alertsOff
          ? 'not_applicable'
          : style === undefined
            ? 'unknown'
            : styleNone
              ? 'problem'
              : 'ok',
      confidence: 'certain',
      source: SRC.alertStyle,
      evidence: {
        alertStyle: style ?? null,
        name:
          style === 0
            ? 'none'
            : style === 1
              ? 'banner'
              : style === 2
                ? 'alert'
                : null,
        alertSetting: s?.alertSetting ?? null,
      },
      platform: P,
      category: 'notifications',
      fix: openNotificationSettings,
    })
  );

  const ts = s?.timeSensitiveSetting;
  items.push(
    makeItem({
      id: 'ios.time-sensitive.disabled',
      title:
        ts === 1
          ? 'Time Sensitive notifications are off'
          : 'Time Sensitive notifications',
      detail:
        ts === undefined
          ? 'Time Sensitive notifications need iOS 15+.'
          : ts === 0
            ? 'The app does not have the Time Sensitive Notifications capability.'
            : ts === 1
              ? 'Time Sensitive notifications are off, so they will not break through Focus or Scheduled Summary.'
              : 'Time Sensitive notifications are allowed.',
      status: !authorized
        ? 'not_applicable'
        : ts === undefined
          ? 'not_applicable'
          : settingStatus(ts),
      confidence: 'certain',
      source: SRC.timeSensitiveSetting,
      evidence: { value: ts ?? null },
      platform: P,
      category: 'notifications',
      fix: openNotificationSettings,
    })
  );
  const ca = s?.criticalAlertSetting;
  items.push(
    makeItem({
      id: 'ios.critical-alerts.disabled',
      title: ca === 1 ? 'Critical alerts are off' : 'Critical alerts',
      detail:
        ca === 0 || ca === undefined
          ? 'Critical alerts need Apple’s critical-alerts entitlement.'
          : ca === 1
            ? 'Critical alerts are off: they will not override silent mode or Focus.'
            : 'Critical alerts are allowed.',
      status: !authorized
        ? 'not_applicable'
        : ca === undefined
          ? 'not_applicable'
          : settingStatus(ca),
      confidence: 'certain',
      source: SRC.criticalAlertSetting,
      evidence: { value: ca ?? null },
      platform: P,
      category: 'notifications',
      fix: openNotificationSettings,
    })
  );
  const sd = s?.scheduledDeliverySetting;
  items.push(
    makeItem({
      id: 'ios.scheduled-summary.enabled',
      title:
        sd === 2
          ? 'Notifications go to the Scheduled Summary'
          : 'Scheduled Summary',
      detail:
        sd === 2
          ? 'Non-time-sensitive notifications are held and delivered in the Scheduled Summary a few times a day.'
          : 'Notifications are delivered immediately.',
      // scheduledDeliverySetting ENABLED = summary is ON = problem
      status:
        !authorized || sd === undefined || sd === 0
          ? 'not_applicable'
          : sd === 2
            ? 'problem'
            : 'ok',
      confidence: 'certain',
      source: SRC.scheduledDeliverySetting,
      evidence: { value: sd ?? null },
      platform: P,
      category: 'notifications',
      fix: openNotificationSettings,
    })
  );

  const bg = val(snap.backgroundRefreshStatus);
  items.push(
    makeItem({
      id: 'ios.background-refresh.disabled',
      title:
        bg !== undefined && bg !== 2
          ? 'Background App Refresh is off'
          : 'Background App Refresh',
      detail:
        bg === 0
          ? 'Background App Refresh is restricted (Screen Time / MDM). Silent (content-available) pushes cannot wake the app.'
          : bg === 1
            ? 'Background App Refresh is off for this app or the device. Silent (content-available) pushes cannot wake the app.'
            : 'Background App Refresh is available.',
      status: bg === undefined ? 'unknown' : bg === 2 ? 'ok' : 'problem',
      baseSeverity: options.usesSilentPush ? 'medium' : 'low',
      confidence: 'certain',
      source: SRC.backgroundRefreshStatus,
      evidence: {
        value: bg ?? null,
        name:
          bg !== undefined ? (IOS_BG_REFRESH[bg as 0 | 1 | 2] ?? null) : null,
      },
      platform: P,
      category: 'power',
      fix: openAppSettings,
    })
  );
  const lpm = val(snap.lowPowerMode);
  items.push(
    makeItem({
      id: 'ios.low-power-mode.on',
      title: lpm ? 'Low Power Mode is on' : 'Low Power Mode off',
      detail: lpm
        ? 'Low Power Mode pauses background refresh and throttles silent pushes until it is turned off.'
        : 'Low Power Mode is off.',
      status: lpm === undefined ? 'unknown' : lpm ? 'problem' : 'ok',
      confidence: 'certain',
      source: SRC.lowPowerMode,
      evidence: { lowPowerMode: lpm ?? null },
      platform: P,
      category: 'power',
    })
  );
  const focus = val(snap.focus);
  items.push(
    makeItem({
      id: 'ios.focus.active',
      title: focus?.isFocused ? 'A Focus is on' : 'Focus',
      detail:
        !focus || !focus.authorized
          ? 'Focus status is only readable with the Communication Notifications capability and user permission; not read.'
          : focus.isFocused
            ? 'A Focus is active. Only time-sensitive notifications and allowed apps break through.'
            : 'No Focus is active.',
      status:
        !focus || !focus.authorized || focus.isFocused === null
          ? 'unknown'
          : focus.isFocused
            ? 'problem'
            : 'ok',
      confidence: 'certain',
      source: SRC.focusStatus,
      evidence: {
        authorized: focus?.authorized ?? null,
        isFocused: focus?.isFocused ?? null,
      },
      platform: P,
      category: 'notifications',
    })
  );
  const reg = val(snap.registeredForRemoteNotifications);
  items.push(
    makeItem({
      id: 'apns.registration.missing',
      title:
        reg === false
          ? 'Not registered for remote notifications'
          : 'APNs registration',
      detail:
        reg === false
          ? 'The app has not called registerForRemoteNotifications (or registration failed), so it has no APNs device token and no push can reach it.'
          : 'The app is registered with APNs.',
      status: reg === undefined ? 'unknown' : reg ? 'ok' : 'problem',
      confidence: 'certain',
      source: SRC.apnsRegistered,
      evidence: {
        registered: reg ?? null,
        apsEnvironment: val(snap.entitlements)?.apsEnvironment ?? null,
      },
      platform: P,
      category: 'transport',
    })
  );
  const d = input.device;
  items.push(
    makeItem({
      id: 'device.info',
      title: `Apple ${d.model}`,
      detail: `${snap.device.systemName} ${d.osVersion}.`,
      status: 'ok',
      confidence: 'certain',
      source: SRC.iosDevice,
      evidence: { model: d.model, osVersion: d.osVersion },
      platform: P,
      category: 'device',
    })
  );
  return items;
}
