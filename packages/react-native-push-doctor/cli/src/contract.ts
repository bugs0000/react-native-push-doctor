/**
 * The ONE place where CLI findings become the shared, FROZEN `DiagnosisItem`
 * (packages/react-native-push-doctor/src/contract.ts, CONTRACT.md §2).
 *
 * The CLI build is a standalone Node program (no RN, no android-oem-settings
 * at runtime), so the frozen types are mirrored here and a typecheck-only
 * conformance test (test/contract-conformance.ts) proves that
 * `CliDiagnosisItem` is assignable to the frozen `DiagnosisItem`.
 * CLI-only data lives in extra OPTIONAL fields (additive, never renames).
 */
import type { Attribution, Location, ResolvedFinding, Severity } from './types';

/** contractVersion of the frozen shared contract this adapter targets. */
export const CONTRACT_VERSION = 1 as const;

// --- mirror of the frozen contract (subset the CLI emits) -----------------
export type Status = 'ok' | 'problem' | 'unknown' | 'not_applicable';
export type ContractConfidence = 'certain' | 'likely' | 'heuristic';
export type ContractPlatform = 'android' | 'ios';
export type ItemCategory =
  'notifications' | 'power' | 'oem' | 'transport' | 'special-access' | 'device';
export type EvidenceValue =
  | string
  | number
  | boolean
  | null
  | readonly (string | number | boolean | null)[]
  | { readonly [key: string]: string | number | boolean | null };
export interface ItemSource {
  api: string;
  url: string;
  kind?: 'api' | 'heuristic' | 'userAttested' | 'probe' | 'dataset';
}
export interface FixAction {
  kind:
    'open-settings' | 'request-permission' | 'request-restricted' | 'manual';
  label: string;
  permission?: string;
  manualSteps?: string[];
  url?: string;
  available?: boolean;
}

export interface CliDiagnosisItem {
  id: string;
  subject?: string;
  title: string;
  detail: string;
  severity: Severity;
  baseSeverity: Severity;
  status: Status;
  confidence: ContractConfidence;
  source: ItemSource;
  evidence: Record<string, EvidenceValue>;
  platform: ContractPlatform;
  fix?: FixAction;
  category?: ItemCategory;
  // --- CLI extensions (optional, additive) ---
  /** Both platforms when the rule is cross-platform (`platform` then holds the primary one). */
  platforms?: ContractPlatform[];
  /** CLI rule group: play-policy | android | ios | dependencies | expo | payload | project. */
  ruleCategory?: string;
  docsUrl?: string;
  fixHint?: string;
  location?: Location;
  /** Which library / file added the permission or component. */
  attribution?: Attribution[];
  /** The build-time edit `--fix` would make. */
  cliFix?: {
    kind: string;
    safe: boolean;
    params?: Record<string, string>;
    automatic?: boolean;
  };
  fingerprint?: string;
  suppressed?: 'baseline' | 'config';
}

const CONFIDENCE: Record<ResolvedFinding['confidence'], ContractConfidence> = {
  high: 'certain',
  medium: 'likely',
  low: 'heuristic',
};

/** Rules whose finding means "could not determine", not "problem". */
const UNKNOWN_RULES = new Set([
  'config.target-sdk-unknown',
  'config.expo-config-unevaluated',
]);

export function itemCategoryFor(id: string): ItemCategory | undefined {
  if (
    /full-screen-intent|exact-alarm|query-all-packages|critical-alerts|time-sensitive/.test(
      id
    )
  )
    return 'special-access';
  if (/battery|fgs/.test(id)) return 'power';
  if (/post-notifications|channel|icon|nse/.test(id)) return 'notifications';
  if (
    /^payload\.|fcm|aps-environment|google-service|remote-notification|push-library/.test(
      id
    )
  )
    return 'transport';
  return undefined;
}

export function toDiagnosisItem(f: ResolvedFinding): CliDiagnosisItem {
  const crashed = !!f.evidence?.crashed;
  const rulePlatform = f.rule.platform;
  const platform: ContractPlatform =
    rulePlatform === 'ios' ||
    (rulePlatform === 'both' && (f.location?.file ?? '').startsWith('ios/'))
      ? 'ios'
      : 'android';
  const evidence: Record<string, EvidenceValue> = { ...(f.evidence ?? {}) };
  const libs = (f.attribution ?? []).map((a) => a.library);
  if (libs.length) evidence.addedBy = libs;
  const file = f.location?.file;
  const item: CliDiagnosisItem = {
    id: f.ruleId,
    title: f.rule.title,
    detail: f.message,
    severity: f.severity,
    baseSeverity: f.baseSeverity ?? f.severity,
    status: crashed || UNKNOWN_RULES.has(f.ruleId) ? 'unknown' : 'problem',
    confidence: CONFIDENCE[f.confidence],
    source: {
      api:
        [file, f.subject && !f.subject.includes('|') ? f.subject : undefined]
          .filter(Boolean)
          .join(': ') || 'project files',
      url: f.rule.docsUrl,
      kind: f.confidence === 'low' ? 'heuristic' : 'api',
    },
    evidence,
    platform,
    ruleCategory: f.rule.category,
    docsUrl: f.rule.docsUrl,
    fingerprint: f.fingerprint,
  };
  if (f.subject) item.subject = f.subject;
  if (rulePlatform === 'both') item.platforms = ['android', 'ios'];
  const category = itemCategoryFor(f.ruleId);
  if (category) item.category = category;
  const hint = f.hint && !/^https?:/.test(f.hint) ? f.hint : f.rule.fixHint;
  if (hint) item.fixHint = hint;
  if (f.fix || hint) {
    item.fix = {
      kind: 'manual',
      label: f.fix?.description ?? hint!,
      manualSteps: [f.fix?.description, hint].filter(
        (x, i, a): x is string => !!x && a.indexOf(x) === i
      ),
      url: f.hint && /^https?:/.test(f.hint) ? f.hint : f.rule.docsUrl,
      available: true,
    };
    if (f.fix?.params?.permission && /add-permission/.test(f.fix.kind))
      item.fix.permission = f.fix.params.permission;
  }
  if (f.fix)
    item.cliFix = {
      kind: f.fix.kind,
      safe: f.fix.safe,
      ...(f.fix.params ? { params: f.fix.params } : {}),
      ...(f.fix.automatic === false ? { automatic: false } : {}),
    };
  if (f.location) item.location = f.location;
  if (f.attribution?.length) item.attribution = f.attribution;
  if (f.suppressed) item.suppressed = f.suppressed;
  return item;
}
