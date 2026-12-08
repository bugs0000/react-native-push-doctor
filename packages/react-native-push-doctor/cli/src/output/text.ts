/** Human output: grouped by category, severity icons, "added by", fix hints, docs links. */
import { countBySeverity, failing } from '../engine';
import type { ResolvedFinding, Severity } from '../types';
import { wrapText, type Style } from './ansi';
import {
  CATEGORY_LABEL,
  TOOL_NAME,
  exitCodeFor,
  type RunReport,
} from './report';

export interface TextOptions {
  style: Style;
  width: number;
  verbosity: 'quiet' | 'normal' | 'verbose';
}

function icon(s: Severity, st: Style): string {
  const u = st.unicode;
  switch (s) {
    case 'critical':
      return st.bold(st.red(u ? '✖' : 'x'));
    case 'high':
      return st.red(u ? '✖' : 'x');
    case 'medium':
      return st.yellow(u ? '▲' : '!');
    case 'low':
      return st.blue(u ? '●' : '-');
    default:
      return st.gray(u ? 'ℹ' : 'i');
  }
}

function label(s: Severity, st: Style): string {
  const t = s.toUpperCase().padEnd(8);
  switch (s) {
    case 'critical':
      return st.bold(st.red(t));
    case 'high':
      return st.red(t);
    case 'medium':
      return st.yellow(t);
    case 'low':
      return st.blue(t);
    default:
      return st.gray(t);
  }
}

const where = (f: ResolvedFinding) =>
  f.location
    ? `${f.location.file}${f.location.line ? `:${f.location.line}` : ''}`
    : '';

export function renderText(r: RunReport, o: TextOptions): string {
  const st = o.style;
  const lines: string[] = [];
  const dot = st.unicode ? ' · ' : ' | ';
  const head = [
    st.bold(`${TOOL_NAME} ${r.toolVersion}`),
    r.command === 'check' ? kindLabel(r.projectKind) : 'payload lint',
    `profile: ${r.profiles.length ? r.profiles.join(', ') : st.yellow('not set')}`,
    `policy ${r.policy.version}`,
  ];
  if (o.verbosity !== 'quiet') {
    lines.push(head.join(dot));
    const inputs = Object.entries(r.inputs)
      .filter(
        ([, v]) =>
          v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)
      )
      .map(
        ([k, v]) =>
          `${st.gray(k)} ${Array.isArray(v) ? v.join(', ') : String(v)}`
      );
    if (inputs.length)
      lines.push(st.dim(wrapText(inputs.join(dot), o.width, '  ')));
    lines.push('');
  }

  const visible = r.findings.filter((f) => !f.suppressed);
  const shown = o.verbosity === 'quiet' ? failing(visible, r.failOn) : visible;
  const pad = '              ';
  const groups = new Map<string, ResolvedFinding[]>();
  for (const f of shown) {
    const g = CATEGORY_LABEL[f.rule.category];
    groups.set(g, [...(groups.get(g) ?? []), f]);
  }
  const order = Object.values(CATEGORY_LABEL);
  for (const g of [...groups.keys()].sort(
    (a, b) => order.indexOf(a) - order.indexOf(b)
  )) {
    const list = groups.get(g)!;
    if (o.verbosity !== 'quiet') lines.push(st.bold(st.underline(g)));
    for (const f of list) {
      if (o.verbosity === 'quiet') {
        lines.push(
          `${icon(f.severity, st)} ${f.severity} ${f.ruleId} ${where(f)} ${f.message}`.trim()
        );
        continue;
      }
      lines.push(
        `  ${icon(f.severity, st)} ${label(f.severity, st)} ${wrapText(f.message, o.width, pad)}`
      );
      const meta = [
        st.gray(f.ruleId),
        where(f) && st.cyan(where(f)),
        o.verbosity === 'verbose' ? st.gray(`confidence ${f.confidence}`) : '',
      ].filter(Boolean);
      lines.push(`${pad}${meta.join(dot)}`);
      if (f.severity === 'info' && o.verbosity !== 'verbose') continue;
      const libs = (f.attribution ?? []).filter((a) => a.library !== 'app');
      if (libs.length) {
        for (const a of libs) {
          const at = a.file
            ? st.gray(` ${a.file}${a.line ? `:${a.line}` : ''}`)
            : '';
          lines.push(
            `${pad}${st.magenta('added by')}  ${st.bold(a.library)}${at}${o.verbosity === 'verbose' ? st.gray(` (${a.via})`) : ''}`
          );
        }
      }
      const hint = f.hint && !/^https?:/.test(f.hint) ? f.hint : f.rule.fixHint;
      if (f.fix)
        lines.push(
          `${pad}${st.green('fix')}       ${wrapText(f.fix.description + (f.fix.kind === 'manual' ? st.gray(' (edit by hand)') : f.fix.automatic === false ? st.gray(' (edit by hand: dynamic config)') : f.fix.safe ? st.gray(' (auto with --fix)') : st.gray(' (--fix --unsafe-fixes)')), o.width, pad + '          ')}`
        );
      else if (hint)
        lines.push(
          `${pad}${st.green('fix')}       ${wrapText(hint, o.width, pad + '          ')}`
        );
      if (f.fix && f.hint && !/^https?:/.test(f.hint))
        lines.push(
          `${pad}${st.green('note')}      ${wrapText(f.hint, o.width, pad + '          ')}`
        );
      const docs = f.hint && /^https?:/.test(f.hint) ? f.hint : f.rule.docsUrl;
      if (docs)
        lines.push(`${pad}${st.blue('docs')}      ${st.underline(docs)}`);
      if (o.verbosity === 'verbose' && f.evidence) {
        lines.push(
          `${pad}${st.gray('evidence')}  ${st.gray(JSON.stringify(f.evidence))}`
        );
      }
    }
    if (o.verbosity !== 'quiet') lines.push('');
  }

  const counts = countBySeverity(r.findings);
  const suppressed = r.findings.filter((f) => f.suppressed).length;
  const fails = failing(r.findings, r.failOn).length;
  const exit = exitCodeFor(r);
  if (o.verbosity === 'quiet') {
    if (fails) lines.push(`${fails} finding(s) at or above ${r.failOn}`);
    return lines.join('\n') + (lines.length ? '\n' : '');
  }
  if (!visible.length) {
    lines.push(
      st.green(
        `${st.unicode ? '✔' : 'ok'} No push notification problems found.`
      ) + (suppressed ? st.gray(` (${suppressed} suppressed by baseline)`) : '')
    );
  } else {
    const parts = (
      ['critical', 'high', 'medium', 'low', 'info'] as Severity[]
    ).map((s) => `${counts[s]} ${s}`);
    lines.push(
      `${st.bold('Summary')}  ${parts.join(dot)}${suppressed ? st.gray(`${dot}${suppressed} suppressed by baseline`) : ''}`
    );
    if (exit) {
      lines.push(
        st.red(
          `${fails} finding(s) at or above "${r.failOn}" -> exit code 1.`
        ) + st.gray(` Explain a rule: ${TOOL_NAME} explain <rule-id>`)
      );
    } else {
      lines.push(
        st.green(`Nothing at or above "${r.failOn}".`) +
          st.gray(
            ' Lower findings are advice: if pushes already work for you, they may not matter.'
          )
      );
    }
  }
  if (!r.profiles.length && r.command === 'check') {
    lines.push(
      st.gray(
        `Tip: set your app profile (--profile chat|calling|alarm|delivery-orders|reminders|marketing) so policy rules use the right severity.`
      )
    );
  }
  return lines.join('\n') + '\n';
}

function kindLabel(k?: string): string {
  switch (k) {
    case 'bare':
      return 'React Native (bare)';
    case 'expo-prebuild':
      return 'Expo (prebuild)';
    case 'expo-managed':
      return 'Expo (managed / CNG)';
    default:
      return 'unknown project';
  }
}
