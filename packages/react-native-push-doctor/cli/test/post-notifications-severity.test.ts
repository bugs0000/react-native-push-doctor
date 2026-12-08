/**
 * Regression tests for real-project runs: POST_NOTIFICATIONS severity follows the
 * push-library detection. Each test failed before its fix.
 */
import { bare, check, cleanupTmp, makeProject } from './helpers';

afterAll(cleanupTmp);

const find = async (
  root: string,
  ruleId: string,
  o: Parameters<typeof check>[1] = {}
) => (await check(root, o)).report.findings.filter((f) => f.ruleId === ruleId);

describe('POST_NOTIFICATIONS severity follows the push-library detection', () => {
  test('only react-native-push-doctor installed: MEDIUM, conditional wording', async () => {
    const [f] = await find(
      makeProject(bare(['INTERNET'])),
      'manifest.post-notifications-missing'
    );
    expect(f).toBeDefined();
    expect(f!.severity).toBe('medium');
    expect(f!.message).toMatch(/if this app shows notifications/i);
  });

  test('a notification library installed: HIGH', async () => {
    const [f] = await find(
      makeProject(
        bare(['INTERNET'], {
          deps: {
            'react-native': '0.81.0',
            '@notifee/react-native': '9.0.0',
          },
        })
      ),
      'manifest.post-notifications-missing'
    );
    expect(f!.severity).toBe('high');
  });

  test('config.no-push-library and the POST_NOTIFICATIONS rule agree on what a push library is', async () => {
    for (const dep of [
      'react-native-firebase', // v5: was only in the no-push-library list
      'react-native-push-notification',
      '@braze/react-native-sdk',
      'customerio-reactnative',
    ]) {
      const r = await check(
        makeProject(
          bare(['INTERNET'], {
            deps: { 'react-native': '0.81.0', [dep]: '1.0.0' },
          })
        )
      );
      const ids = r.report.findings.map((f) => f.ruleId);
      expect(ids).not.toContain('config.no-push-library');
      expect(
        r.report.findings.find(
          (f) => f.ruleId === 'manifest.post-notifications-missing'
        )?.severity
      ).toBe('high');
    }
  });

  test('an iOS-only push library does not make the Android rule fire', async () => {
    const ids = (
      await check(
        makeProject(
          bare(['INTERNET'], {
            deps: {
              'react-native': '0.81.0',
              '@react-native-community/push-notification-ios': '1.11.0',
            },
          })
        )
      )
    ).report.findings.map((f) => f.ruleId);
    expect(ids).not.toContain('manifest.post-notifications-missing');
    expect(ids).not.toContain('config.no-push-library');
  });
});
