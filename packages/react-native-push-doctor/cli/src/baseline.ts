/**
 * Baseline file: accept today's known findings, fail CI only on new ones.
 * Fingerprints = rule id + subject + contributing libraries (no line numbers or
 * message text), so they survive manifest edits and wording changes.
 */
import * as fs from 'fs';
import { ConfigError } from './config';
import type { ResolvedFinding } from './types';

export interface BaselineFile {
  schemaVersion: 1;
  tool: 'react-native-push-doctor';
  items: {
    fingerprint: string;
    ruleId: string;
    subject?: string;
    message: string;
  }[];
}

/** fingerprint -> rule id (the rule id tells whether an entry's rule ran, for stale counting). */
export function readBaseline(file: string): Map<string, string> {
  let data: BaselineFile;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new ConfigError(
      `Cannot read baseline ${file}: ${(e as Error).message}`
    );
  }
  if (!data || data.schemaVersion !== 1 || !Array.isArray(data.items))
    throw new ConfigError(
      `${file} is not a push-doctor baseline (schemaVersion 1)`
    );
  return new Map(data.items.map((i) => [i.fingerprint, i.ruleId]));
}

export function writeBaseline(
  file: string,
  findings: ResolvedFinding[]
): number {
  const items = findings
    .filter((f) => !f.suppressed || f.suppressed === 'baseline')
    .map((f) => ({
      fingerprint: f.fingerprint,
      ruleId: f.ruleId,
      subject: f.subject,
      message: f.message,
    }))
    .sort((a, b) =>
      a.ruleId + a.fingerprint < b.ruleId + b.fingerprint ? -1 : 1
    );
  const unique = items.filter(
    (x, i) => items.findIndex((y) => y.fingerprint === x.fingerprint) === i
  );
  const data: BaselineFile = {
    schemaVersion: 1,
    tool: 'react-native-push-doctor',
    items: unique,
  };
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  return unique.length;
}
