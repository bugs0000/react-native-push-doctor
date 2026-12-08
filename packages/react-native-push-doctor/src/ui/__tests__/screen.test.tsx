import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { Text } from 'react-native';
import type { DiagnosisItem, UseDiagnosisResult } from '../../contract';
import { NotificationHealthScreen } from '../NotificationHealthScreen';
import type { NotificationHealthScreenProps } from '../NotificationHealthScreen';
import { __setOptionalModules } from '../optional';
import {
  androidProblems,
  androidUnknownOnly,
  fakeDiagnosis,
  fixResult,
  iosAllGood,
  iosProblems,
} from '../__fixtures__/reports';

const base: Partial<NotificationHealthScreenProps> = {
  appName: 'Chat',
  reduceMotion: true,
  insets: { top: 0, bottom: 0 },
  devMode: true,
};

function renderScreen(
  diagnosis: UseDiagnosisResult,
  props: Partial<NotificationHealthScreenProps> = {}
) {
  return render(
    <NotificationHealthScreen {...base} diagnosis={diagnosis} {...props} />
  );
}

afterEach(() => {
  __setOptionalModules({ svg: undefined, safeArea: undefined });
  jest.useRealTimers();
});

describe('states', () => {
  it('problems: summary, severity sections, fix buttons', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()), {
      look: 'android',
      colorScheme: 'light',
    });
    expect(screen.getByText('Messages may not arrive')).toBeTruthy();
    expect(screen.getByTestId('health-summary-count')).toHaveTextContent('5');
    expect(screen.getByTestId('health-section-critical')).toBeTruthy();
    expect(screen.getByTestId('health-section-unknown')).toBeTruthy();
    expect(
      screen.getByText('Battery setting stops Chat in the background')
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: 'Set to Unrestricted: Battery setting stops Chat in the background',
      })
    ).toBeTruthy();
    // Heuristic items are labelled as a guess.
    expect(screen.getByText('Best guess from app history')).toBeTruthy();
    // Items with no setting say so instead of showing a fake button.
    expect(
      screen.getAllByText(
        'There’s no setting for this. It clears as you use Chat.'
      ).length
    ).toBeGreaterThan(0);
    // Passed list is collapsed when there are problems.
    expect(
      screen.getByRole('button', { name: '5 checks passed' })
    ).toBeCollapsed();
  });

  it('unknown-only is never "everything checks out"', async () => {
    await renderScreen(fakeDiagnosis(androidUnknownOnly()));
    expect(screen.getByText('Notifications are set up well')).toBeTruthy();
    expect(screen.queryByText('Everything checks out')).toBeNull();
    expect(screen.getByText('Is Chat on a sleeping apps list?')).toBeTruthy();
  });

  it('all good opens the passed list', async () => {
    await renderScreen(fakeDiagnosis(iosAllGood()), { look: 'ios' });
    expect(screen.getByText('Everything checks out')).toBeTruthy();
    expect(screen.getByText('Time Sensitive on')).toBeTruthy();
  });

  it('loading', async () => {
    await renderScreen(fakeDiagnosis(null, { loading: true }));
    expect(screen.getByTestId('health-loading')).toBeTruthy();
    expect(screen.getByText('Checking your notifications…')).toBeTruthy();
  });

  it('error explains the missing native module and retries', async () => {
    const d = fakeDiagnosis(null, {
      error: new Error(
        'react-native-push-doctor native module is not linked. Rebuild the app'
      ),
    });
    await renderScreen(d);
    expect(
      screen.getByText(
        /Rebuild the app after installing react-native-push-doctor/
      )
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(d.calls.refresh).toBe(1);
  });

  it('empty', async () => {
    const r = androidProblems();
    r.items = [];
    await renderScreen(fakeDiagnosis(r));
    expect(screen.getByTestId('health-empty')).toBeTruthy();
  });

  it('static report mode shows no fix buttons', async () => {
    await render(
      <NotificationHealthScreen {...base} report={androidProblems()} />
    );
    expect(
      screen.queryByRole('button', { name: /Set to Unrestricted/ })
    ).toBeNull();
    expect(screen.getByText('Messages may not arrive')).toBeTruthy();
  });
});

describe('fix flow', () => {
  it('fixed: shows "Fixed" in place, then moves to Passed', async () => {
    jest.useFakeTimers();
    const r = androidProblems();
    const d = fakeDiagnosis(r);
    const onFixResult = jest.fn();
    await renderScreen(d, { onFixResult, fixedHoldMs: 1000 });
    await fireEvent.press(
      screen.getByTestId('health-fix-android.battery.restricted')
    );
    expect(d.calls.fix[0]?.id).toBe('android.battery.restricted');
    expect(onFixResult).toHaveBeenCalledWith(
      expect.objectContaining({ stateChanged: true }),
      expect.anything()
    );
    expect(screen.getByTestId('health-fix-fixed')).toBeTruthy();
    expect(screen.getByText('Fixing, one step at a time')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });
    expect(screen.queryByTestId('health-fix-fixed')).toBeNull();
  });

  it('opening -> away -> checking phases follow AppState', async () => {
    let resolve: (v: ReturnType<typeof fixResult>) => void = () => {};
    const r = androidProblems();
    const d = fakeDiagnosis(r, {
      fix: (it) =>
        new Promise((res) => {
          resolve = res as typeof resolve;
          expect(it).toBeTruthy();
        }),
    });
    await renderScreen(d);
    await fireEvent.press(
      screen.getByTestId('health-fix-android.battery.restricted')
    );
    expect(screen.getByTestId('health-fix-opening')).toBeTruthy();
    const { AppState } = require('react-native');
    const listeners = (AppState.addEventListener as jest.Mock).mock.calls
      .filter((c: unknown[]) => c[0] === 'change')
      .map((c: unknown[]) => c[1] as (s: string) => void);
    await act(async () => listeners.forEach((l) => l('background')));
    expect(screen.getByTestId('health-fix-away')).toBeTruthy();
    await act(async () => listeners.forEach((l) => l('active')));
    expect(screen.getByTestId('health-fix-checking')).toBeTruthy();
    expect(screen.getByText(/Checking what changed in Settings/)).toBeTruthy();
    await act(async () =>
      resolve(fixResult(r.items[1] as DiagnosisItem, false))
    );
    expect(screen.getByTestId('health-fix-still')).toBeTruthy();
    // Samsung steps appear inline.
    expect(screen.getByText('Unrestricted')).toBeTruthy();
  });

  it('unknown outcome asks the user and records the answer', async () => {
    const r = androidProblems();
    const sleeping = r.items.find(
      (i) => i.id === 'oem.sleeping-apps'
    ) as DiagnosisItem;
    const onAttest = jest.fn();
    const d = fakeDiagnosis(r, {
      fix: async () => fixResult(sleeping, 'unknown'),
    });
    await renderScreen(d, { onAttest });
    await fireEvent.press(screen.getByTestId('health-fix-oem.sleeping-apps'));
    expect(screen.getByTestId('health-fix-ask')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('health-attest-yes'));
    expect(onAttest).toHaveBeenCalledWith(sleeping, true);
    expect(d.calls.attest[0]?.[1]).toBe(true);
  });

  it('"Not yet" does not attest false; it shows steps', async () => {
    const r = androidProblems();
    const sleeping = r.items.find(
      (i) => i.id === 'oem.sleeping-apps'
    ) as DiagnosisItem;
    const d = fakeDiagnosis(r, {
      fix: async () => fixResult(sleeping, 'unknown'),
    });
    await renderScreen(d);
    await fireEvent.press(screen.getByTestId('health-fix-oem.sleeping-apps'));
    await fireEvent.press(screen.getByTestId('health-attest-no'));
    expect(d.calls.attest).toHaveLength(0);
    expect(screen.getByTestId('health-fix-still')).toBeTruthy();
  });

  it('nothing opened -> manual steps; thrown -> failed with retry', async () => {
    const r = androidProblems();
    const battery = r.items[1] as DiagnosisItem;
    const d = fakeDiagnosis(r, {
      fix: async () => fixResult(battery, 'unknown', null),
    });
    await renderScreen(d);
    await fireEvent.press(
      screen.getByTestId('health-fix-android.battery.restricted')
    );
    expect(
      screen.getByText(
        'This phone has no direct link to this setting. Follow these steps.'
      )
    ).toBeTruthy();

    const onFixError = jest.fn();
    const d2 = fakeDiagnosis(r, {
      fix: async () => {
        throw new Error('boom');
      },
    });
    await screen.rerender(
      <NotificationHealthScreen
        {...base}
        diagnosis={d2}
        onFixError={onFixError}
      />
    );
    await fireEvent.press(
      screen.getByTestId('health-fix-android.channel.blocked#messages')
    );
    expect(screen.getByText('Settings didn’t open.')).toBeTruthy();
    expect(onFixError).toHaveBeenCalled();
  });

  it('"Show me how" opens the illustrated sheet with sourced maker steps and help links; primary runs the fix', async () => {
    const d = fakeDiagnosis(androidProblems());
    const onOpenLink = jest.fn();
    await renderScreen(d, { onOpenLink });
    await fireEvent.press(
      screen.getByTestId('health-how-android.battery.restricted')
    );
    const sheet = screen.getByTestId('health-steps-sheet');
    expect(
      within(sheet).getByText('A few quick steps in Samsung Settings.')
    ).toBeTruthy();
    expect(
      within(sheet).getByText('Your screens may look a little different.')
    ).toBeTruthy();
    // Samsung step from the android-oem-settings dataset, quotes -> bold.
    expect(within(sheet).getByText('Unrestricted')).toBeTruthy();
    const link = within(sheet).getByRole('link', {
      name: 'dontkillmyapp.com: Samsung',
    });
    await fireEvent.press(link);
    expect(onOpenLink).toHaveBeenCalledWith(
      'https://dontkillmyapp.com/samsung'
    );
    await fireEvent.press(within(sheet).getByTestId('health-steps-primary'));
    expect(d.calls.fix).toHaveLength(1);
  });

  it('minor rows fix on tap', async () => {
    const d = fakeDiagnosis(androidProblems());
    await renderScreen(d);
    await fireEvent.press(screen.getByTestId('health-row-android.dnd.active'));
    expect(d.calls.fix[0]?.id).toBe('android.dnd.active');
  });
});

describe('options and slots', () => {
  it('strings override + language pack + profile noun', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()), {
      strings: { title: 'صحة الإشعارات', profileNoun: { chat: 'Chats' } },
      rtl: true,
    });
    expect(screen.getByText('صحة الإشعارات')).toBeTruthy();
    expect(screen.getByText('Chats may not arrive')).toBeTruthy();
  });

  it('render slots replace parts', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()), {
      renderIssueCard: (v, _p, d) =>
        v.item.id === 'android.battery.restricted' ? (
          <Text>custom card</Text>
        ) : (
          d
        ),
      renderFooter: () => <Text>my footer</Text>,
      renderSummary: (c, d) => (
        <>
          <Text>score {c.report?.score}</Text>
          {d}
        </>
      ),
    });
    expect(screen.getByText('custom card')).toBeTruthy();
    expect(screen.getByText('my footer')).toBeTruthy();
    expect(screen.getByText('score 31')).toBeTruthy();
    expect(
      screen.queryByText('Battery setting stops Chat in the background')
    ).toBeNull();
  });

  it('summaryValue="score" shows the 0-100 score', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()), {
      summaryValue: 'score',
    });
    expect(screen.getByText('31')).toBeTruthy();
  });

  it('devMode panel shows raw evidence', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()));
    await fireEvent.press(screen.getByTestId('health-dev'));
    await fireEvent.press(
      screen.getByRole('tab', { name: 'battery.restricted' })
    );
    expect(screen.getByTestId('health-dev-json')).toHaveTextContent(
      /isBackgroundRestricted/
    );
  });

  it('devMode off hides the developer button', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()), { devMode: false });
    expect(screen.queryByTestId('health-dev')).toBeNull();
  });

  it('share uses onShareReport when given', async () => {
    const onShareReport = jest.fn();
    await renderScreen(fakeDiagnosis(androidProblems()), { onShareReport });
    await fireEvent.press(screen.getByTestId('health-share'));
    expect(onShareReport).toHaveBeenCalledWith(
      expect.objectContaining({ score: 31 }),
      expect.stringContaining('[!] critical')
    );
  });

  it('without react-native-svg the ring becomes a segment bar', async () => {
    __setOptionalModules({ svg: null });
    await renderScreen(fakeDiagnosis(androidProblems()));
    expect(screen.getByTestId('health-segment-bar')).toBeTruthy();
    expect(screen.queryByTestId('health-score-ring')).toBeNull();
  });

  it('with react-native-svg the ring is drawn', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()));
    expect(screen.getByTestId('health-score-ring')).toBeTruthy();
  });
});

describe('pull to refresh', () => {
  it('re-checks on pull', async () => {
    const d = fakeDiagnosis(androidProblems());
    await renderScreen(d);
    const rc = screen.getByTestId('health-scroll').props.refreshControl;
    expect(rc).toBeTruthy();
    await act(async () => rc.props.onRefresh());
    expect(d.calls.refresh).toBe(1);
  });
});

describe('accessibility', () => {
  it('every button has a name; headers and summary are exposed', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()));
    for (const b of screen.getAllByRole('button')) {
      expect(b.props.accessibilityLabel || '').not.toBe('');
    }
    expect(screen.getAllByRole('header').length).toBeGreaterThanOrEqual(6);
    expect(screen.getByRole('summary')).toBeTruthy();
    expect(
      screen.getByRole('image', {
        name: '5 to fix, 1 to confirm, 5 of 11 checks passed',
      })
    ).toBeTruthy();
  });

  it('section headers carry a text label, not colour alone', async () => {
    await renderScreen(fakeDiagnosis(androidProblems()));
    expect(
      screen.getByRole('header', { name: 'Blocks notifications, 1' })
    ).toBeTruthy();
    expect(
      screen.getByRole('header', { name: 'Only you can check these, 1' })
    ).toBeTruthy();
  });
});

describe('snapshots', () => {
  const cases: [
    string,
    () => UseDiagnosisResult,
    Partial<NotificationHealthScreenProps>,
  ][] = [
    [
      'android light problems',
      () => fakeDiagnosis(androidProblems()),
      { look: 'android', colorScheme: 'light' },
    ],
    [
      'android dark unknown-only',
      () => fakeDiagnosis(androidUnknownOnly()),
      { look: 'android', colorScheme: 'dark' },
    ],
    [
      'ios light problems',
      () => fakeDiagnosis(iosProblems()),
      { look: 'ios', colorScheme: 'light' },
    ],
    [
      'ios dark all good',
      () => fakeDiagnosis(iosAllGood()),
      { look: 'ios', colorScheme: 'dark' },
    ],
    ['loading', () => fakeDiagnosis(null, { loading: true }), {}],
  ];
  for (const [name, d, p] of cases) {
    it(name, async () => {
      const r = d();
      // Stable "checked" time for snapshots.
      if (r.report) {
        r.report.generatedAt = new Date().toISOString();
      }
      // RefreshControl is passed to the host ScrollView as an element prop,
      // which the snapshot serializer cannot print: covered separately below.
      await renderScreen(r, { ...p, pullToRefresh: false });
      expect(screen.toJSON()).toMatchSnapshot();
    });
  }
});

describe('round 2 review', () => {
  it('ignores a second fix while one is still in flight', async () => {
    const r = androidProblems();
    const pending: Array<(v: ReturnType<typeof fixResult>) => void> = [];
    const d = fakeDiagnosis(r);
    const calls: DiagnosisItem[] = [];
    d.fix = (it) =>
      new Promise((res) => {
        calls.push(it as DiagnosisItem);
        pending.push(res as (v: ReturnType<typeof fixResult>) => void);
      });
    await renderScreen(d);
    await fireEvent.press(
      screen.getByTestId('health-fix-android.battery.restricted')
    );
    await fireEvent.press(
      screen.getByTestId('health-fix-android.channel.blocked#messages')
    );
    expect(calls).toHaveLength(1);
    await act(async () =>
      pending[0]?.(fixResult(r.items[1] as DiagnosisItem, false))
    );
    // After the first settles, another fix may start.
    await fireEvent.press(
      screen.getByTestId('health-fix-android.channel.blocked#messages')
    );
    expect(calls).toHaveLength(2);
  });

  it('announces every fix outcome on iOS too (ask, manual, failed, checking)', async () => {
    const { AccessibilityInfo, AppState } = require('react-native');
    const spy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    const r = androidProblems();
    const sleeping = r.items.find(
      (i) => i.id === 'oem.sleeping-apps'
    ) as DiagnosisItem;
    const battery = r.items[1] as DiagnosisItem;
    let resolve: (v: ReturnType<typeof fixResult>) => void = () => {};
    const d = fakeDiagnosis(r, {
      fix: () =>
        new Promise((res) => {
          resolve = res as typeof resolve;
        }),
    });
    await renderScreen(d);
    await fireEvent.press(screen.getByTestId('health-fix-oem.sleeping-apps'));
    const listeners = (AppState.addEventListener as jest.Mock).mock.calls
      .filter((c: unknown[]) => c[0] === 'change')
      .map((c: unknown[]) => c[1] as (s: string) => void);
    await act(async () => listeners.forEach((l) => l('background')));
    await act(async () => listeners.forEach((l) => l('active')));
    expect(spy).toHaveBeenCalledWith('Checking again');
    await act(async () => resolve(fixResult(sleeping, 'unknown')));
    expect(spy).toHaveBeenLastCalledWith(
      expect.stringContaining('Did you change it?')
    );
    const n = spy.mock.calls.length;

    const d2 = fakeDiagnosis(r, {
      fix: async () => fixResult(battery, 'unknown', null),
    });
    await screen.rerender(
      <NotificationHealthScreen {...base} diagnosis={d2} />
    );
    await fireEvent.press(
      screen.getByTestId('health-fix-android.battery.restricted')
    );
    expect(spy.mock.calls.length).toBe(n + 1);
    expect(spy.mock.calls[n]?.[0]).toContain('no direct link');

    const d3 = fakeDiagnosis(r, {
      fix: async () => {
        throw new Error('boom');
      },
    });
    await screen.rerender(
      <NotificationHealthScreen {...base} diagnosis={d3} />
    );
    await fireEvent.press(
      screen.getByTestId('health-fix-android.channel.blocked#messages')
    );
    expect(spy.mock.calls[spy.mock.calls.length - 1]?.[0]).toContain(
      'didn’t open'
    );
    spy.mockRestore();
  });

  it('privacy note text meets WCAG AA contrast in light and dark', async () => {
    const { contrast, LIGHT_COLORS, DARK_COLORS } = require('../theme');
    for (const [scheme, colors] of [
      ['light', LIGHT_COLORS],
      ['dark', DARK_COLORS],
    ] as const) {
      await renderScreen(fakeDiagnosis(androidProblems()), {
        colorScheme: scheme,
      });
      const note = screen.getByText(
        'Checks run on this phone only. Nothing is sent anywhere.'
      );
      const flat = require('react-native').StyleSheet.flatten(note.props.style);
      expect(contrast(flat.color, colors.bg)).toBeGreaterThanOrEqual(4.5);
      screen.unmount();
    }
  });
});
