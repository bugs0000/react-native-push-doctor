/**
 * The README Quick Start path with nothing injected: the screen calls the
 * real useDiagnosis() -> diagnose() -> native module. The native module is
 * replaced with the core's own test fake (or null = not linked).
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { __setNativeModuleForTests } from '../../native';
import { fakeNative } from '../../__tests__/fixtures/nativeMock';
import { healthyIos } from '../../__tests__/fixtures/snapshots';
import { setPlatform } from '../../__tests__/helpers';
import { NotificationHealthScreen } from '../NotificationHealthScreen';

afterEach(() => __setNativeModuleForTests(undefined));

describe('Quick Start (no injection)', () => {
  it('native module not linked: renders a calm screen, no crash, no fake "all good"', async () => {
    setPlatform('ios');
    __setNativeModuleForTests(null);
    await render(
      <NotificationHealthScreen appName="Chat" pullToRefresh={false} devMode />
    );
    expect(
      await screen.findByTestId('notification-health-screen')
    ).toBeTruthy();
    expect(screen.queryByText('Everything checks out')).toBeNull();
    expect(screen.getByText('Couldn’t check this phone')).toBeTruthy();
    expect(screen.getByTestId('health-summary-notchecked')).toBeTruthy();
    // Developers see the runtime's reason; device fields ("unknown") are hidden.
    expect(screen.getByText('Native module not available')).toBeTruthy();
    expect(screen.queryByTestId('health-collapse-info')).toBeNull();
  });

  it('iOS, notifications denied: real diagnose() shows the card; Fix opens iOS Settings', async () => {
    setPlatform('ios');
    const n = fakeNative({
      ios: () =>
        healthyIos({
          settings: {
            ...(healthyIos().settings as object),
            authorizationStatus: 1,
          } as never,
        }),
    });
    __setNativeModuleForTests(n);
    await render(
      <NotificationHealthScreen
        appName="Chat"
        profile="chat"
        pullToRefresh={false}
      />
    );
    const btn = await screen.findByTestId(
      'health-fix-ios.notifications.denied'
    );
    expect(
      screen.getByText('Notifications are turned off for Chat')
    ).toBeTruthy();
    await fireEvent.press(btn);
    expect(n.openIosSettings).toHaveBeenCalledWith('notifications');
  });
});
