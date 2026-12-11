import { toGithub } from '../src/output/github';
import type { RunReport } from '../src/output/report';
import type { ResolvedFinding, RuleMeta, Severity } from '../src/types';

const baseRule: RuleMeta = {
  id: 'test.rule',
  title: 'Test rule',
  category: 'project',
  platform: 'both',
  defaultSeverity: 'medium',
  docsUrl: 'https://example.com/rule',
  sources: [],
  description: 'Rule used by the GitHub formatter tests.',
  scope: 'project',
};

function finding(overrides: Partial<ResolvedFinding> = {}): ResolvedFinding {
  const { rule: ruleOverride, ...findingOverrides } = overrides;
  const ruleId = findingOverrides.ruleId ?? baseRule.id;
  return {
    ruleId,
    severity: 'medium',
    confidence: 'high',
    message: 'Finding message.',
    fingerprint: `fingerprint-${ruleId}`,
    ...findingOverrides,
    rule: { ...baseRule, id: ruleId, ...ruleOverride },
  };
}

function report(findings: ResolvedFinding[]): RunReport {
  return {
    command: 'check',
    toolVersion: '0.0.0-test',
    root: '/repo',
    inputs: {},
    profiles: [],
    policy: { version: 'test', date: '2026-12-11', origin: 'bundled' },
    failOn: 'high',
    findings,
    rules: findings.map((item) => item.rule),
    generatedAt: '2026-12-11T00:00:00.000Z',
  };
}

describe('toGithub', () => {
  test('maps every severity to the matching workflow-command level', () => {
    const levels: Array<[Severity, 'error' | 'warning' | 'notice']> = [
      ['critical', 'error'],
      ['high', 'error'],
      ['medium', 'warning'],
      ['low', 'notice'],
      ['info', 'notice'],
    ];
    const lines = toGithub(
      report(
        levels.map(([severity]) =>
          finding({ ruleId: `test.${severity}`, severity })
        )
      )
    )
      .trimEnd()
      .split('\n');

    levels.forEach(([severity, level], index) => {
      expect(lines[index]).toMatch(
        new RegExp(`^::${level} title=test\\.${severity} \\(${severity}\\)::`)
      );
    });
  });

  test('escapes data and properties while keeping one physical output line', () => {
    const output = toGithub(
      report([
        finding({
          ruleId: 'rule:id,part',
          severity: 'high',
          message: 'Used 100%\r\nbroken',
          location: { file: 'src/a:b,c.ts', line: 12, column: 3 },
        }),
      ]),
      'workspace/'
    );

    expect(output).toBe(
      '::error file=workspace/src/a%3Ab%2Cc.ts,line=12,col=3,title=rule%3Aid%2Cpart (high)::Used 100%25%0D%0Abroken https://example.com/rule\n'
    );
    expect(output.split('\n')).toHaveLength(2);
  });

  test('omits file properties for absolute paths and missing locations', () => {
    const lines = toGithub(
      report([
        finding({ location: { file: '/tmp/AndroidManifest.xml', line: 4 } }),
        finding({ ruleId: 'test.no-location' }),
      ])
    )
      .trimEnd()
      .split('\n');

    expect(lines).toHaveLength(2);
    expect(lines[0]).not.toContain('file=');
    expect(lines[0]).not.toContain('line=');
    expect(lines[1]).not.toContain('file=');
  });

  test('omits suppressed findings and returns an empty string for no output', () => {
    expect(toGithub(report([finding({ suppressed: 'baseline' })]))).toBe('');
    expect(toGithub(report([]))).toBe('');
  });

  test('adds deduplicated attribution and fix hints only when present', () => {
    const withDetails = finding({
      attribution: [
        { library: 'lib-a', via: 'library-manifest' },
        { library: 'lib-a', via: 'merged-manifest' },
        { library: 'lib-b', via: 'expo-plugin' },
      ],
      rule: { ...baseRule, fixHint: 'Apply the fix.' },
    });
    const plain = finding({ ruleId: 'test.plain' });
    const lines = toGithub(report([withDetails, plain]))
      .trimEnd()
      .split('\n');

    expect(lines[0]).toContain(
      'Finding message. Added by: lib-a, lib-b. Fix: Apply the fix.'
    );
    expect(lines[0].match(/lib-a/g)).toHaveLength(1);
    expect(lines[1]).not.toContain('Added by:');
    expect(lines[1]).not.toContain('Fix:');
  });
});
