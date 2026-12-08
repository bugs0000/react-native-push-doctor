/**
 * GitHub Actions workflow commands (`--format github`): findings show up as
 * annotations on the PR diff with no SARIF upload / code-scanning setup.
 * Format: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands
 */
import type { ResolvedFinding, Severity } from '../types';
import type { RunReport } from './report';

const LEVEL: Record<Severity, 'error' | 'warning' | 'notice'> = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'notice',
  info: 'notice',
};

const escData = (s: string) =>
  s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escProp = (s: string) =>
  escData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

function line(f: ResolvedFinding, uriPrefix: string): string {
  const props: string[] = [];
  const loc = f.location;
  if (loc?.file && !loc.file.startsWith('/')) {
    props.push(`file=${escProp(uriPrefix + loc.file)}`);
    if (loc.line) props.push(`line=${loc.line}`);
    if (loc.column) props.push(`col=${loc.column}`);
  }
  props.push(`title=${escProp(`${f.ruleId} (${f.severity})`)}`);
  const by = f.attribution?.length
    ? ` Added by: ${[...new Set(f.attribution.map((a) => a.library))].join(', ')}.`
    : '';
  const fix = f.rule.fixHint ? ` Fix: ${f.rule.fixHint}` : '';
  return `::${LEVEL[f.severity]} ${props.join(',')}::${escData(`${f.message}${by}${fix} ${f.rule.docsUrl}`)}`;
}

export function toGithub(r: RunReport, uriPrefix = ''): string {
  const out = r.findings
    .filter((f) => !f.suppressed)
    .map((f) => line(f, uriPrefix));
  return out.length ? out.join('\n') + '\n' : '';
}
