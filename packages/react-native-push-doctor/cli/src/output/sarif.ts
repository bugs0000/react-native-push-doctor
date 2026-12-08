/**
 * SARIF 2.1.0 output (GitHub code scanning, Azure DevOps, VS Code SARIF viewer).
 * Spec: https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html
 */
import { toDiagnosisItem } from '../contract';
import type { ResolvedFinding, RuleMeta, Severity } from '../types';
import { TOOL_NAME, TOOL_URI, type RunReport } from './report';

const LEVEL: Record<Severity, 'error' | 'warning' | 'note'> = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'note',
  info: 'note',
};

/** GitHub uses security-severity (0-10) to bucket results; these are policy, not security, but the ordering helps triage. */
const RANK: Record<Severity, string> = {
  critical: '9.0',
  high: '7.0',
  medium: '5.0',
  low: '3.0',
  info: '1.0',
};

function ruleDescriptor(m: RuleMeta) {
  const sources = m.sources
    .map(
      (s) =>
        `- ${s.url}${s.quote ? `\n  > ${s.verbatim ? '' : '(paraphrase) '}${s.quote.replace(/\n/g, ' ')}` : ''}`
    )
    .join('\n');
  return {
    id: m.id,
    name: m.id.replace(/[^A-Za-z0-9]+(.)?/g, (_x, c: string | undefined) =>
      c ? c.toUpperCase() : ''
    ),
    shortDescription: { text: m.title },
    fullDescription: { text: m.description.replace(/`/g, '') },
    helpUri: m.docsUrl || undefined,
    help: {
      text: `${m.description.replace(/`/g, '')}${m.fixHint ? `\nFix: ${m.fixHint}` : ''}`,
      markdown: `${m.description}${m.fixHint ? `\n\n**Fix:** ${m.fixHint}` : ''}${sources ? `\n\n**Sources**\n${sources}` : ''}`,
    },
    defaultConfiguration: { level: LEVEL[m.defaultSeverity] },
    properties: {
      'category': m.category,
      'platform': m.platform,
      'tags': [
        ...new Set([
          'push-notifications',
          m.category,
          m.platform,
          ...(m.tags ?? []),
        ]),
      ],
      'problem.severity':
        LEVEL[m.defaultSeverity] === 'note'
          ? 'recommendation'
          : LEVEL[m.defaultSeverity],
    },
  };
}

/**
 * SARIF artifactLocation (§3.4): project files are relative to %SRCROOT%; files outside the
 * project keep an absolute file:// URI (POSIX "/x" and Windows "C:/x", which `rel()` emits).
 */
export function artifactLocation(
  file: string,
  uriPrefix = ''
): { uri: string; uriBaseId?: string } {
  if (file.startsWith('/')) return { uri: encodeURI('file://' + file) };
  if (/^[A-Za-z]:\//.test(file)) return { uri: encodeURI('file:///' + file) };
  return { uri: encodeURI(uriPrefix + file), uriBaseId: '%SRCROOT%' };
}

/** `uriPrefix`: path from the repository root to the project root (monorepos), e.g. 'apps/mobile/'. */
export function toSarif(r: RunReport, uriPrefix = ''): Record<string, unknown> {
  const uri = (file: string) => artifactLocation(file, uriPrefix);
  const rules = [...r.rules].sort((a, b) => (a.id < b.id ? -1 : 1));
  const index = new Map(rules.map((m, i) => [m.id, i]));
  const results = r.findings.map((f: ResolvedFinding) => {
    const item = toDiagnosisItem(f);
    const res: Record<string, unknown> = {
      ruleId: f.ruleId,
      ruleIndex: index.get(f.ruleId),
      level: LEVEL[f.severity],
      message: {
        text:
          f.message +
          ((f.attribution ?? []).some((a) => a.library !== 'app')
            ? ` [added by: ${(f.attribution ?? []).map((a) => a.library).join(', ')}]`
            : '') +
          (item.fixHint ? ` Fix: ${item.fixHint}` : ''),
      },
      partialFingerprints: { 'pushDoctor/v1': f.fingerprint },
      properties: {
        'severity': f.severity,
        'confidence': f.confidence,
        'security-severity': RANK[f.severity],
        ...(f.attribution?.length ? { attribution: f.attribution } : {}),
        ...(f.evidence ? { evidence: f.evidence } : {}),
      },
    };
    const file = f.location?.file;
    if (file) {
      const phys: Record<string, unknown> = { artifactLocation: uri(file) };
      if (f.location?.line)
        phys.region = {
          startLine: f.location.line,
          ...(f.location.column ? { startColumn: f.location.column } : {}),
        };
      res.locations = [{ physicalLocation: phys }];
    }
    const related = (f.attribution ?? []).filter(
      (a) => a.file && a.library !== 'app'
    );
    if (related.length) {
      res.relatedLocations = related.map((a, i) => ({
        id: i,
        message: { text: `added by ${a.library}` },
        physicalLocation: {
          artifactLocation: uri(a.file!),
          ...(a.line ? { region: { startLine: a.line } } : {}),
        },
      }));
    }
    if (f.suppressed)
      res.suppressions = [
        {
          kind: 'external',
          justification:
            f.suppressed === 'baseline'
              ? 'Listed in the push-doctor baseline file'
              : 'Disabled in config',
        },
      ];
    return res;
  });
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: TOOL_NAME,
            version: r.toolVersion,
            semanticVersion: r.toolVersion,
            informationUri: TOOL_URI,
            rules: rules.map(ruleDescriptor),
          },
        },
        automationDetails: { id: `push-doctor/${r.command}/` },
        invocations: [
          {
            executionSuccessful: true,
            endTimeUtc: r.generatedAt,
            ...(r.warnings?.length
              ? {
                  toolConfigurationNotifications: r.warnings.map((w) => ({
                    level: 'warning',
                    message: { text: w },
                  })),
                }
              : {}),
          },
        ],
        results,
        properties: {
          profiles: r.profiles,
          policyVersion: r.policy.version,
          projectKind: r.projectKind ?? null,
        },
      },
    ],
  };
}
