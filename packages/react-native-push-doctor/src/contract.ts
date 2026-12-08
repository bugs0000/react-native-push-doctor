/**
 * react-native-push-doctor: FROZEN SHARED CONTRACT (contractVersion 1).
 *
 * Shared by the runtime (diagnose / fix), the CLI (lint), the UI screen and
 * the dataset. After the freeze, changes are ADDITIVE ONLY (new optional
 * fields, new union members, new item ids) and every change is logged in
 * CONTRACT.md.
 *
 * Everything here is plain, JSON-serialisable data, so a DiagnosisReport can
 * be logged, uploaded, rendered by the CLI or diffed in tests.
 */
import type {
  OemDataset,
  Purpose,
  RestrictedFlag,
  RomId,
} from 'android-oem-settings';

export type {
  Candidate,
  DatasetSignature,
  IntentExtra,
  IntentSpec,
  KnownFailure,
  MakerEntry,
  OemDataset,
  Purpose,
  RestrictedFlag,
  RomId,
  SourceRef,
  Verification,
} from 'android-oem-settings';

export const CONTRACT_VERSION = 1 as const;
/** DiagnosisReport.schemaVersion */
export const REPORT_SCHEMA_VERSION = 1 as const;

// ---------------------------------------------------------------------------
// Enumerations (string-literal unions + frozen arrays; tree-shakeable,
// serialisable; no TS enums)
// ---------------------------------------------------------------------------

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export const SEVERITIES: readonly Severity[] = [
  'critical',
  'high',
  'medium',
  'low',
  'info',
] as const;
/** Numeric rank: critical 4 ... info 0. */
export const SEVERITY_RANK: Readonly<Record<Severity, number>> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

/**
 * ok             = checked, healthy
 * problem        = checked, something blocks or degrades delivery
 * unknown        = cannot be read on this device/OS (no public API, probe
 *                  failed, timed out). Never a fake boolean.
 * not_applicable = does not apply (API level too low, permission not
 *                  declared, other platform, profile does not need it)
 */
export type Status = 'ok' | 'problem' | 'unknown' | 'not_applicable';
export const STATUSES: readonly Status[] = [
  'ok',
  'problem',
  'unknown',
  'not_applicable',
] as const;

/**
 * certain   = read from a documented platform API
 * likely    = documented API, but interpretation depends on OEM behaviour
 * heuristic = inferred (kill history, boot-count delta, brand fallback)
 */
export type Confidence = 'certain' | 'likely' | 'heuristic';
export const CONFIDENCES: readonly Confidence[] = [
  'certain',
  'likely',
  'heuristic',
] as const;

export type Platform = 'android' | 'ios';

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

/**
 * Custom re-ranking. `weights` maps an item id or an id prefix ending in
 * ".*" (e.g. "android.battery.*", "oem.*") to a severity SHIFT in levels
 * (-4..+4). Exact ids win over prefixes; longer prefixes win over shorter.
 * Shifts are applied after the base profile's shifts (they replace the base
 * profile's value for the same key).
 */
export interface CustomProfile {
  /** Start from this built-in profile (default: none = base severities). */
  base?: Profile;
  /** Name shown in the report (default "custom"). */
  name?: string;
  weights: Record<string, number>;
}

// ---------------------------------------------------------------------------
// Item ids (namespace)
// ---------------------------------------------------------------------------

/**
 * Item id namespace (stable, dotted, kebab-case segments):
 *   android.*   Android platform state (runtime)
 *   ios.*       iOS platform state (runtime)
 *   fcm.*       Firebase Cloud Messaging (runtime)
 *   apns.*      APNs registration (runtime)
 *   oem.*       OEM-specific screens/state (runtime, dataset-driven)
 *   device.*    device facts (runtime, severity info)
 *   probe.*     add-on probes (e.g. probe.miui.autostart)
 *   custom.*    app-defined probes
 *   RESERVED for the CLI lint lane: manifest.*, policy.*, payload.*,
 *   plist.*, config.*  (never emitted at runtime)
 */
export const RUNTIME_ITEM_IDS = [
  // Android: notifications
  'android.notifications.permission-denied',
  'android.notifications.blocked',
  'android.notifications.paused',
  'android.channel.blocked',
  'android.channel.missing',
  'android.channel.low-importance',
  'android.channel-group.blocked',
  // Android: power / background
  'android.battery.restricted',
  'android.battery.optimized',
  'android.battery.saver-on',
  'android.standby.bucket',
  'android.hibernation.eligible',
  'android.data-saver.restricted',
  'android.process.killed',
  'android.boot.autostart-blocked',
  // Android: special access
  'android.exact-alarm.denied',
  'android.fsi.denied',
  'android.dnd.active',
  // Android: transport
  'android.gms.unavailable',
  'fcm.token.missing',
  'fcm.priority.downgraded',
  // OEM (dataset-driven, status usually "unknown")
  'oem.autostart',
  'oem.background-activity',
  'oem.app-launch',
  'oem.sleeping-apps',
  'oem.battery',
  'oem.miui.optimization-off',
  'oem.sony.stamina',
  // iOS
  'ios.notifications.denied',
  'ios.notifications.not-determined',
  'ios.notifications.provisional',
  'ios.alerts.disabled',
  'ios.alert-style.none',
  'ios.sound.disabled',
  'ios.badge.disabled',
  'ios.lockscreen.disabled',
  'ios.notification-center.disabled',
  'ios.time-sensitive.disabled',
  'ios.critical-alerts.disabled',
  'ios.scheduled-summary.enabled',
  'ios.background-refresh.disabled',
  'ios.low-power-mode.on',
  'ios.focus.active',
  'apns.registration.missing',
  // Device facts
  'device.info',
] as const;
export type RuntimeItemId = (typeof RUNTIME_ITEM_IDS)[number];

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

/** Where a fact came from: API name + primary doc URL. */
export interface ItemSource {
  /** e.g. "PowerManager.isIgnoringBatteryOptimizations" */
  api: string;
  /** developer.android.com / developer.apple.com / firebase.google.com URL */
  url: string;
  /** api | heuristic | userAttested | probe | dataset */
  kind?: 'api' | 'heuristic' | 'userAttested' | 'probe' | 'dataset';
}

export type EvidenceValue =
  | string
  | number
  | boolean
  | null
  | readonly (string | number | boolean | null)[]
  | { readonly [key: string]: string | number | boolean | null };

/** Raw values the verdict was based on (sdkInt, importance, bucket...). */
export type Evidence = Record<string, EvidenceValue>;

export type FixKind =
  /** Open a settings screen (dataset candidates, tried in order). */
  | 'open-settings'
  /** Show a runtime permission dialog (POST_NOTIFICATIONS, iOS authorization). */
  | 'request-permission'
  /** Play-restricted direct action (REQUEST_IGNORE_BATTERY_OPTIMIZATIONS dialog). Only when the config-plugin flag is on. */
  | 'request-restricted'
  /** Nothing to launch; show manual steps / docs. */
  | 'manual';

/** Serializable description of how to fix an item. Executed by fix(item). */
export interface FixAction {
  kind: FixKind;
  /** Settings purpose (dataset Purpose) for open-settings / request-restricted. */
  purpose?: Purpose;
  /** Short button label ("Open battery settings"). */
  label: string;
  /**
   * Ordered dataset candidate ids that fix() will try (OEM first, then
   * AOSP). Computed at diagnose() time for this device; informational.
   */
  candidates?: string[];
  /** Permission for request-permission ("android.permission.POST_NOTIFICATIONS" | "ios.notifications"). */
  permission?: string;
  /** Channel id for channel fixes. */
  channelId?: string;
  /** Present when the action needs a config-plugin flag. */
  requires?: RestrictedFlag;
  /** Human steps when no screen can be opened reliably (CC-BY DKMA text may be linked). */
  manualSteps?: string[];
  /** Further reading (dontkillmyapp.com page, Android doc). */
  url?: string;
  /** Item ids re-checked after the user returns (default: this item). */
  recheck?: string[];
  /**
   * false when fix() cannot open anything useful on this device; the UI then
   * shows guided steps as the main action. Default true.
   */
  available?: boolean;
  unavailableReason?: FixUnavailableReason;
}

export type FixUnavailableReason =
  /** Needs a config-plugin flag that is off (see `requires`). */
  | 'restricted-flag-off'
  /** No dataset screen for this device; only generic settings. */
  | 'no-screen'
  /** Not possible on this platform / OS version. */
  | 'platform'
  /** Native module missing (Expo Go, web, tests). */
  | 'native-unavailable';

/** User attestation for items that can't be read (OEM autostart). */
export interface Attestation {
  value: boolean;
  /** ISO date-time */
  at: string;
}

export interface DiagnosisItem {
  /** Stable dotted id, e.g. "android.battery.restricted". See RUNTIME_ITEM_IDS. */
  id: string;
  /**
   * Optional sub-key when an id can occur more than once (channel id, channel
   * group id). Item identity = id + subject.
   */
  subject?: string;
  title: string;
  detail: string;
  /** Severity AFTER profile re-ranking. */
  severity: Severity;
  /** Severity before profile re-ranking (study A §6.7 base model). */
  baseSeverity: Severity;
  status: Status;
  confidence: Confidence;
  source: ItemSource;
  evidence: Evidence;
  platform: Platform;
  fix?: FixAction;
  /** Tags for grouping in UIs: "notifications" | "power" | "oem" | "transport" | "special-access" | "device". */
  category?: ItemCategory;
  /**
   * Set when the user confirmed the state via attest(). The status stays
   * "unknown" (never a fake "ok"); attested-true items carry no score penalty.
   */
  attested?: Attestation;
}

export type ItemCategory =
  'notifications' | 'power' | 'oem' | 'transport' | 'special-access' | 'device';

// ---------------------------------------------------------------------------
// Fix results
// ---------------------------------------------------------------------------

export type AttemptOutcome =
  | 'opened'
  | 'not-found'
  | 'security-exception'
  | 'error'
  /** Skipped: restricted flag off, sdk out of range, permission not declared. */
  | 'skipped';

export interface FixAttempt {
  /** Dataset candidate id, or "permission:<name>" / "ios:<url>". */
  candidateId: string;
  outcome: AttemptOutcome;
  /** Exception class / message, or skip reason. */
  error?: string;
}

export interface FixResult {
  itemId: string;
  subject?: string;
  /**
   * What actually launched (never a lie: a generic fallback is reported as
   * generic). null when nothing could be opened.
   */
  opened: {
    candidateId: string;
    /** oem = maker screen, aosp = specific AOSP screen, generic = app details / settings root, permission-dialog, ios-settings */
    kind: 'oem' | 'aosp' | 'generic' | 'permission-dialog' | 'ios-settings';
    purpose?: Purpose;
  } | null;
  attempts: FixAttempt[];
  /**
   * After the user returned to the app (AppState active) the item was
   * re-checked. 'unknown' when the item cannot be read (OEM autostart) or the
   * user did not return before the timeout.
   */
  stateChanged: boolean | 'unknown';
  before: DiagnosisItem;
  after?: DiagnosisItem;
  durationMs: number;
}

export interface FixOptions {
  /** Wait for the app to return to foreground and re-check (default true). */
  recheck?: boolean;
  /** Max wait for the return, ms (default 120000). */
  recheckTimeoutMs?: number;
  /** Channel id override for channel fixes. */
  channelId?: string;
  /**
   * iOS: authorization options for a "request-permission" fix (default
   * alert, sound, badge). Additive v1.1.
   */
  iosPermissionOptions?: IosAuthorizationOption[];
}

/**
 * UNAuthorizationOptions names (iOS). "criticalAlert" needs Apple's
 * entitlement; "provisional" asks quietly without a dialog. Additive v1.1.
 * https://developer.apple.com/documentation/usernotifications/unauthorizationoptions
 */
export type IosAuthorizationOption =
  | 'alert'
  | 'sound'
  | 'badge'
  | 'carPlay'
  | 'provisional'
  | 'criticalAlert'
  | 'providesAppNotificationSettings';

/** Result of requestNotificationPermission(). */
export type PermissionRequestResult =
  'granted' | 'denied' | 'blocked' | 'unavailable';

// ---------------------------------------------------------------------------
// Diagnose
// ---------------------------------------------------------------------------

export interface ChannelExpectation {
  id: string;
  /** "alerts" channels must be >= IMPORTANCE_HIGH for heads-up (chat/calling). Default "alerts". */
  role?: 'alerts' | 'default' | 'silent';
}

export interface DiagnoseOptions {
  /** Re-rank severities for the app type (default: none = base model). */
  profile?: Profile | CustomProfile;
  /** Notification channels to audit (Android 8+). */
  channels?: (string | ChannelExpectation)[];
  /** Only run these item ids (exact or "prefix.*"). */
  include?: string[];
  /** Skip these item ids (exact or "prefix.*"). */
  exclude?: string[];
  /**
   * Does the app rely on exact alarms? Default: auto (true when
   * SCHEDULE_EXACT_ALARM or USE_EXACT_ALARM is declared).
   */
  usesExactAlarms?: boolean;
  /** Does the app rely on full-screen intents? Default: auto (USE_FULL_SCREEN_INTENT declared). */
  usesFullScreenIntent?: boolean;
  /** Does the app rely on silent/background pushes (iOS content-available)? Default false. */
  usesSilentPush?: boolean;
  /** Check the FCM token (only when @react-native-firebase or firebase-messaging is linked). Default true. */
  checkFcmToken?: boolean;
  /** Per-probe timeout, ms (default 3000). A timed-out probe yields status "unknown". */
  timeoutMs?: number;
  /** Add-on probes (react-native-push-doctor-miui, custom). */
  probes?: DiagnosisProbe[];
  /** Override the dataset (tests, custom data). Default: bundled or refreshed. */
  dataset?: OemDataset;
  /** Include status "ok" / "not_applicable" items in the report (default true). */
  includeHealthy?: boolean;
}

export interface DeviceInfo {
  platform: Platform;
  /** Build.MANUFACTURER (Android) / "Apple" */
  manufacturer: string;
  /** Build.BRAND (Android) / "Apple" */
  brand: string;
  model: string;
  rom: RomId | 'ios';
  /** Human ROM name ("HyperOS") */
  romName: string;
  /** Normalised dotted ROM version, "" when unknown. */
  romVersion: string;
  /** Android API level; null on iOS. */
  sdkInt: number | null;
  /** Android release / iOS version string. */
  osVersion: string;
  /** MIUI/HyperOS region. */
  region?: string;
  /** Matched dataset maker key ("xiaomi"), null when none. */
  makerKey: string | null;
  /** Display name of the maker ("Xiaomi"), null when none. */
  makerName: string | null;
  /** dontkillmyapp aggressiveness 0..5, null when unknown. */
  aggressiveness: number | null;
}

export interface DiagnosisReport {
  schemaVersion: 1;
  /** Sorted: problems first, then severity, confidence, id. */
  items: DiagnosisItem[];
  /** 0..100 (100 = nothing found). See CONTRACT.md "Score". */
  score: number;
  /** Profile name used ("chat", "custom", or null). */
  profile: string | null;
  device: DeviceInfo;
  datasetVersion: string;
  datasetSource: 'bundled' | 'remote' | 'custom';
  /** ISO date-time */
  generatedAt: string;
  /** react-native-push-doctor version */
  libraryVersion: string;
  durationMs: number;
  /** Counts by status for quick UI summaries. */
  counts: Record<Status, number>;
}

// ---------------------------------------------------------------------------
// Extension points
// ---------------------------------------------------------------------------

export interface ProbeContext {
  device: DeviceInfo;
  dataset: OemDataset;
  profile: Profile | CustomProfile | undefined;
  /** App package / bundle id. */
  appId: string;
  /**
   * additive v1.1: core items before the probe merge (so a probe can reuse
   * core's dataset fix / evidence for the item it replaces).
   */
  items?: readonly DiagnosisItem[];
}

/**
 * Add-on probe. Returned items go through the same profile ranking and
 * sorting. Must never throw for "can't read": return status "unknown".
 */
export interface DiagnosisProbe {
  /** e.g. "probe.miui.autostart" */
  id: string;
  platforms: Platform[];
  run(ctx: ProbeContext): Promise<DiagnosisItem[]>;
  /** Optional custom fixer for the items this probe emits. */
  fix?(item: DiagnosisItem, ctx: ProbeContext): Promise<FixResult | null>;
}

// ---------------------------------------------------------------------------
// Dataset refresh + telemetry
// ---------------------------------------------------------------------------

export interface DatasetRefreshOptions {
  /** HTTPS URL of a signed dataset JSON. No default: refresh is OFF unless set. */
  url: string;
  /** base64 raw ed25519 public key(s). Default: the package's bundled key. */
  publicKeys?: Record<string, string>;
  /** Min interval between network checks, ms (default 24 h). */
  minIntervalMs?: number;
  /** fetch timeout, ms (default 8000). */
  timeoutMs?: number;
  /** Max response size in bytes (default 1 MiB). Larger bodies are rejected. (additive v1.1) */
  maxBytes?: number;
}

export type DatasetRefreshOutcome =
  | 'updated'
  | 'not-modified'
  | 'skipped-interval'
  | 'rejected-signature'
  | 'rejected-schema'
  | 'rejected-downgrade'
  /** additive v1.1: dataset.expiresAt has passed. */
  | 'rejected-expired'
  /** additive v1.1: body larger than maxBytes. */
  | 'rejected-size'
  | 'network-error'
  | 'disabled';

export interface DatasetRefreshResult {
  outcome: DatasetRefreshOutcome;
  datasetVersion: string;
  source: 'bundled' | 'remote';
  error?: string;
}

/**
 * Opt-in anonymous telemetry event (G9). No device ids, no user ids, no app
 * ids beyond what the developer's own endpoint already knows.
 */
export interface TelemetryEvent {
  type: 'fix-attempt';
  /** Dataset candidate id */
  intentId: string;
  purpose?: Purpose;
  makerKey: string | null;
  rom: string;
  romVersion: string;
  sdk: number | null;
  outcome: AttemptOutcome | 'state-changed' | 'state-unchanged';
  datasetVersion: string;
  libraryVersion: string;
}

export interface TelemetryOptions {
  /** Developer-supplied HTTPS endpoint (POST JSON array of TelemetryEvent). No default exists. */
  endpoint?: string;
  /** Or a callback (send it yourself). */
  onEvent?: (event: TelemetryEvent) => void;
  /** Extra headers for the endpoint (auth). */
  headers?: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export interface UseDiagnosisOptions extends DiagnoseOptions {
  /** Run on mount (default true). */
  auto?: boolean;
  /** Re-run when the app returns to foreground (default true). */
  refreshOnForeground?: boolean;
}

export interface UseDiagnosisResult {
  report: DiagnosisReport | null;
  loading: boolean;
  error: Error | null;
  refresh(): Promise<DiagnosisReport | null>;
  /** Run an item's fix; resolves after the re-check. */
  fix(item: DiagnosisItem | string, options?: FixOptions): Promise<FixResult>;
  /** Item key (id or id#subject) currently being fixed. */
  fixing: string | null;
  lastFix: FixResult | null;
  /** Record the user's answer for an item that can't be read; re-ranks the report. */
  attest(item: DiagnosisItem | string, value: boolean): Promise<void>;
}

/** Key of an item: "id" or "id#subject". */
export function itemKey(item: Pick<DiagnosisItem, 'id' | 'subject'>): string {
  return item.subject ? `${item.id}#${item.subject}` : item.id;
}
