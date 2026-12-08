/**
 * Human guidance per maker (data/guidance/guidance.json, CC-BY-4.0): short manual
 * steps per purpose, a risk ranking (dontkillmyapp.com-style) and links out.
 * Code: MIT.
 */
import guidanceJson from '../data/guidance/guidance.json';
import type { Purpose, SourceRef } from './types';

/** Guidance-only "purpose": no settings intent exists for it. */
export type GuidanceTopic = Purpose | 'lock-in-recents';

export type Risk = 'severe' | 'high' | 'moderate' | 'low' | 'minimal';

export interface MakerGuidance {
  name: string;
  risk: Risk;
  aggressiveness: number;
  /** true when the score is not a dontkillmyapp.com award (see dataset aggressivenessSource.note). */
  aggressivenessInferred: boolean;
  /** dontkillmyapp.com ranking position (1 = worst), null when not listed. */
  dkmaPosition: number | null;
  summary: string;
  /** Steps per topic. Text contains the {appName} placeholder. */
  steps: Partial<Record<GuidanceTopic, string[]>>;
  quirks?: string[];
  links: Array<{ title: string; url: string }>;
  sources: SourceRef[];
}

export interface RankingEntry {
  rank: number;
  maker: string;
  name: string;
  aggressiveness: number;
  risk: Risk;
  dkmaPosition: number | null;
  inferred: boolean;
}

export interface Conflict {
  id: string;
  title: string;
  candidates: string[];
  status: 'open' | 'resolved';
  resolution: string;
}

export interface GuidanceDocument {
  schemaVersion: 1;
  datasetVersion: string;
  license: string;
  attribution: SourceRef[];
  placeholders: string[];
  riskScale: Record<Risk, string>;
  ranking: RankingEntry[];
  makers: Record<string, MakerGuidance>;
  generic: {
    summary: string;
    steps: Partial<Record<GuidanceTopic, string[]>>;
    sources: SourceRef[];
  };
  conflicts: Conflict[];
}

/** The bundled guidance document. */
export const guidance: GuidanceDocument =
  guidanceJson as unknown as GuidanceDocument;

function fillName(steps: string[], appName: string): string[] {
  return steps.map((s) => s.split('{appName}').join(appName));
}

export interface StepsResult {
  steps: string[];
  /** "maker" = maker-specific text; "generic" = stock-Android fallback. */
  from: 'maker' | 'generic' | 'none';
  links: Array<{ title: string; url: string }>;
}

/**
 * Manual steps for a maker key (dataset maker key, e.g. from findMaker()) and
 * topic, with {appName} filled. Falls back to generic stock-Android steps.
 */
export function getManualSteps(
  makerKey: string | null | undefined,
  topic: GuidanceTopic,
  appName: string,
  doc: GuidanceDocument = guidance
): StepsResult {
  const m = makerKey ? doc.makers[makerKey] : undefined;
  const own = m?.steps[topic];
  if (own && own.length)
    return { steps: fillName(own, appName), from: 'maker', links: m.links };
  const gen = doc.generic.steps[topic];
  if (gen && gen.length)
    return {
      steps: fillName(gen, appName),
      from: 'generic',
      links: m?.links ?? [],
    };
  return { steps: [], from: 'none', links: m?.links ?? [] };
}

/** Makers ordered worst-first (aggressiveness, then dontkillmyapp position). */
export function getRanking(doc: GuidanceDocument = guidance): RankingEntry[] {
  return doc.ranking;
}

export function getMakerGuidance(
  makerKey: string,
  doc: GuidanceDocument = guidance
): MakerGuidance | undefined {
  return doc.makers[makerKey];
}
