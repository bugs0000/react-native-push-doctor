import { dataset } from 'android-oem-settings';
import { buildIosDevice } from '../diagnose';
import { iosItems } from '../ios/rules';
import { healthyIos } from './fixtures/snapshots';

const flags = {
  batteryExemptionRequest: false,
  fullScreenIntent: false,
  exactAlarm: false,
};
function run(snap = healthyIos(), options = {}) {
  const device = buildIosDevice(snap);
  const items = iosItems({ snap, device, dataset, options, flags });
  return { items, get: (id: string) => items.find((i) => i.id === id)! };
}

describe('ios rules', () => {
  it('healthy', () => {
    const { items } = run();
    expect(items.filter((i) => i.status === 'problem')).toEqual([]);
    for (const i of items) {
      expect(i.source.url).toMatch(/^https:\/\/developer\.apple\.com/);
    }
  });
  it('denied', () => {
    const { get } = run(
      healthyIos({
        settings: {
          ...(healthyIos().settings as object),
          authorizationStatus: 1,
        } as never,
      })
    );
    expect(get('ios.notifications.denied').status).toBe('problem');
    expect(get('ios.notifications.denied').fix?.candidates?.[0]).toBe(
      'ios:notification-settings'
    );
    expect(get('ios.alerts.disabled').status).toBe('not_applicable');
  });
  it('not determined -> request permission fix', () => {
    const { get } = run(
      healthyIos({
        settings: {
          ...(healthyIos().settings as object),
          authorizationStatus: 0,
        } as never,
      })
    );
    expect(get('ios.notifications.not-determined')).toMatchObject({
      status: 'problem',
      fix: { kind: 'request-permission' },
    });
  });
  it('alerts off, summary on, bg refresh off, low power', () => {
    const s = {
      ...(healthyIos().settings as object),
      alertSetting: 1,
      scheduledDeliverySetting: 2,
    };
    const { get } = run(
      healthyIos({
        settings: s as never,
        backgroundRefreshStatus: 1,
        lowPowerMode: true,
      }),
      { usesSilentPush: true }
    );
    expect(get('ios.alerts.disabled').status).toBe('problem');
    expect(get('ios.scheduled-summary.enabled').status).toBe('problem');
    expect(get('ios.background-refresh.disabled')).toMatchObject({
      status: 'problem',
      baseSeverity: 'medium',
    });
    expect(get('ios.low-power-mode.on').status).toBe('problem');
  });
  it('focus unknown without authorization (never prompts)', () => {
    expect(run().get('ios.focus.active').status).toBe('unknown');
    expect(
      run(healthyIos({ focus: { authorized: true, isFocused: true } })).get(
        'ios.focus.active'
      ).status
    ).toBe('problem');
  });
  it('APNs not registered', () => {
    expect(
      run(healthyIos({ registeredForRemoteNotifications: false })).get(
        'apns.registration.missing'
      ).status
    ).toBe('problem');
  });
  it('critical alert not supported -> n/a', () => {
    expect(run().get('ios.critical-alerts.disabled').status).toBe(
      'not_applicable'
    );
  });
});

describe('R2-9 banner style "None" (alertStyle)', () => {
  const withSettings = (extra: object) =>
    healthyIos({
      settings: { ...(healthyIos().settings as object), ...extra } as never,
    });
  it('alerts on but style None = no banner: problem', () => {
    const { get } = run(withSettings({ alertStyle: 0 }));
    expect(get('ios.alert-style.none')).toMatchObject({
      status: 'problem',
      severity: 'medium',
      category: 'notifications',
    });
    expect(get('ios.alert-style.none').fix?.kind).toBe('open-settings');
  });
  it('banner / alert styles are ok', () => {
    expect(
      run(withSettings({ alertStyle: 1 })).get('ios.alert-style.none').status
    ).toBe('ok');
    expect(
      run(withSettings({ alertStyle: 2 })).get('ios.alert-style.none').status
    ).toBe('ok');
  });
  it('alerts already disabled: not reported twice', () => {
    const { get } = run(withSettings({ alertStyle: 0, alertSetting: 1 }));
    expect(get('ios.alert-style.none').status).toBe('not_applicable');
  });
  it('not authorized: not applicable', () => {
    const { get } = run(
      withSettings({ alertStyle: 0, authorizationStatus: 1 })
    );
    expect(get('ios.alert-style.none').status).toBe('not_applicable');
  });
});
