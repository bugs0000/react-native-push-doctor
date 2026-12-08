/**
 * Internal types of the push-doctor CLI.
 *
 * Rules emit `Finding`s. One adapter (`contract.ts`) turns a Finding into the
 * shared `DiagnosisItem` shape from push-doctor/CONTRACT.md, so the text, JSON
 * and SARIF renderers and the in-app diagnose() all speak the same item.
 */

/** Severity ladder shared with the runtime diagnose() (DECISIONS.md). */
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export const SEVERITIES: readonly Severity[] = [
  'critical',
  'high',
  'medium',
  'low',
  'info',
] as const;

export type Confidence = 'high' | 'medium' | 'low';

export type Profile =
  'chat' | 'calling' | 'alarm' | 'delivery-orders' | 'reminders' | 'marketing';
export const PROFILES: readonly Profile[] = [
  'chat',
  'calling',
  'alarm',
  'delivery-orders',
  'reminders',
  'marketing',
] as const;

export type Platform = 'android' | 'ios' | 'both';

export type Category =
  | 'play-policy'
  | 'android'
  | 'ios'
  | 'dependencies'
  | 'expo'
  | 'payload'
  | 'project';

export interface SourceRef {
  /** Primary documentation URL (developer.android.com, support.google.com, developer.apple.com, firebase.google.com...). */
  url: string;
  /** Exact quote when `verbatim` is true, otherwise a paraphrase. */
  quote?: string;
  verbatim?: boolean;
  /** ISO date the quote was checked against the live page. */
  retrieved?: string;
}

export interface RuleMeta {
  /** Stable, documented id. Never renamed once released. */
  id: string;
  title: string;
  category: Category;
  platform: Platform;
  defaultSeverity: Severity;
  /** Severity override per declared app profile. With several profiles the least severe wins. */
  profileSeverity?: Partial<Record<Profile, Severity>>;
  /** The main doc link shown as "Learn more". */
  docsUrl: string;
  sources: SourceRef[];
  /** One paragraph shown by `explain`, markdown allowed. */
  description: string;
  /** Short fix advice shown under each finding. */
  fixHint?: string;
  /** 'project' rules run in `check`; 'payload' rules run in `lint-payload`. */
  scope: 'project' | 'payload';
  tags?: string[];
}

export type AttributionVia =
  | 'merger-report'
  | 'library-manifest'
  | 'app-manifest'
  | 'expo-config'
  | 'expo-plugin'
  | 'merged-manifest'
  | 'unknown';

export interface Attribution {
  /** npm package name, gradle module (`:foo`), maven coordinate, or `app`. */
  library: string;
  file?: string;
  line?: number;
  via: AttributionVia;
}

export interface Location {
  /** Project-relative, forward slashes. */
  file: string;
  line?: number;
  column?: number;
}

export type FixKind =
  | 'manifest-remove-permission'
  | 'manifest-add-permission'
  | 'expo-block-permission'
  | 'expo-add-permission'
  | 'manual';

export interface FixAction {
  kind: FixKind;
  /** Safe fixes run with --fix; unsafe ones need --fix --unsafe-fixes or --fix-rule <id>. */
  safe: boolean;
  description: string;
  /** Data the fixer needs, e.g. { permission: 'android.permission.X' }. */
  params?: Record<string, string>;
  /** false when the target cannot be rewritten (dynamic app.config.js/ts): --fix prints a manual step. */
  automatic?: boolean;
}

export interface Finding {
  ruleId: string;
  severity: Severity;
  /** Severity before profile re-ranking (defaults to the rule's defaultSeverity when the rule is profile-aware). */
  baseSeverity?: Severity;
  confidence: Confidence;
  message: string;
  /** What the finding is about (permission name, package name, header). Part of the baseline fingerprint. */
  subject?: string;
  location?: Location;
  attribution?: Attribution[];
  evidence?: Record<string, string | number | boolean | null>;
  fix?: FixAction;
  /** Overrides RuleMeta.fixHint for this finding. */
  hint?: string;
}

/** A finding after engine post-processing. */
export interface ResolvedFinding extends Finding {
  rule: RuleMeta;
  fingerprint: string;
  suppressed?: 'baseline' | 'config';
}

export interface Rule<Ctx> {
  meta: RuleMeta;
  check(ctx: Ctx): Finding[] | Promise<Finding[]>;
}
