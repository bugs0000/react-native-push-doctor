/**
 * Shareable diagnostic report. Plain text first (readable in any chat or
 * support ticket), full JSON appended so support can paste it into tools.
 * Uses the core Share API (Clipboard is no longer in React Native core).
 */
import { Share } from 'react-native';
import type { DiagnosisReport } from '../contract';
import { itemKey } from '../contract';
import { copyFor, deviceName, deviceOs } from './adapter';
import type { HealthStrings } from './strings';
import { EN } from './strings';

export interface ReportTextOptions {
  strings?: HealthStrings;
  appName?: string;
  /** Append the raw JSON report (default true). */
  includeJson?: boolean;
}

const MARK: Record<string, string> = {
  problem: '[!]',
  unknown: '[?]',
  ok: '[ok]',
  not_applicable: '[-]',
};

export function formatReportText(
  report: DiagnosisReport,
  opts: ReportTextOptions = {}
): string {
  const s = opts.strings ?? EN;
  const app = opts.appName ?? 'this app';
  const d = report.device;
  const lines: string[] = [
    `${s.title}: ${app}`,
    `${deviceName(d)} (${d.manufacturer} ${d.model}), ${deviceOs(d)}`,
    `Score ${report.score}/100, profile ${report.profile ?? 'none'}, dataset ${report.datasetVersion} (${report.datasetSource})`,
    `Generated ${report.generatedAt} by react-native-push-doctor ${report.libraryVersion}`,
    '',
  ];
  for (const it of report.items) {
    if (it.id.startsWith('device.')) {
      continue;
    }
    const copy = copyFor(it, s, app);
    const att = it.attested
      ? ` (user says ${it.attested.value ? 'yes' : 'no'})`
      : '';
    const title = it.status === 'ok' ? copy.okTitle : copy.title;
    lines.push(
      `${MARK[it.status] ?? '[ ]'} ${it.severity.padEnd(8)} ${itemKey(it)}: ${title}${att}`
    );
  }
  if (opts.includeJson !== false) {
    lines.push('', '--- JSON ---', JSON.stringify(report, null, 2));
  }
  return lines.join('\n');
}

export async function shareReport(
  report: DiagnosisReport,
  opts: ReportTextOptions & { title?: string } = {}
): Promise<boolean> {
  try {
    const r = await Share.share({
      title: opts.title ?? (opts.strings ?? EN).title,
      message: formatReportText(report, opts),
    });
    return r.action === Share.sharedAction;
  } catch {
    return false;
  }
}
