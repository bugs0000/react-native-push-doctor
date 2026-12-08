/**
 * android-oem-settings: data types (FROZEN CONTRACT, schemaVersion 1).
 *
 * The JSON Schema in ../schema/dataset.schema.json is the machine-readable
 * twin of these types. Changes after the freeze must be ADDITIVE ONLY and are
 * logged in /CONTRACT.md.
 *
 * Code: MIT. Data (../data/*.json): CC-BY-4.0.
 */

/** Major schema version. Bumped only for breaking changes. */
export const SCHEMA_VERSION = 1 as const;

/**
 * ROM identifiers. Detection order lives in ROM_DETECTION_RULES (rom.ts) and
 * is part of the contract: HyperOS before MIUI, realmeUI before ColorOS,
 * HarmonyOS NEXT before HarmonyOS.
 */
export type RomId =
  | 'hyperos'
  | 'miui'
  | 'realmeui'
  | 'coloros'
  | 'originos'
  | 'funtouchos'
  | 'magicos'
  | 'harmonyos-next'
  | 'harmonyos'
  | 'emui'
  | 'oneui'
  | 'oxygenos'
  | 'h2os'
  | 'flyme'
  | 'nebulaaios'
  | 'redmagicos'
  | 'myos'
  | 'mifavor'
  | 'nubiaui'
  | 'smartisanos'
  | 'eui'
  | 'zui'
  | 'zuxos'
  | 'obricui'
  | 'rogui'
  | '360ui'
  | 'hios'
  | 'xos'
  | 'itelos'
  | 'stock'
  | 'unknown';

/**
 * What a settings screen is FOR. Never mix purposes (AutoStarter #81/#86).
 */
export type Purpose =
  /** OEM autostart / boot start / chain launch list. */
  | 'autostart'
  /** OEM battery screen (per-app or global) that is not the AOSP optimisation list. */
  | 'battery'
  /** AOSP battery optimisation (Doze whitelist) list or request dialog. */
  | 'battery-optimization'
  /** Android 12+ per-app battery page (Unrestricted / Optimized / Restricted). */
  | 'battery-usage-detail'
  /** OEM "allow background activity" / protected apps / never-sleeping. */
  | 'background-activity'
  /** Huawei/Honor "App launch" (manage manually: auto-launch, secondary launch, run in background). */
  | 'app-launch'
  /** Samsung "Sleeping / Deep sleeping / Never sleeping apps". */
  | 'sleeping-apps'
  /** Global battery saver / power saving mode. */
  | 'power-saver'
  /** App details (App info) page. */
  | 'app-details'
  /** App notification settings. */
  | 'notifications'
  /** One channel's notification settings. */
  | 'channel-notifications'
  /** OEM or AOSP permission editor. */
  | 'permissions'
  /** Android 14+ full-screen intent special access. */
  | 'full-screen-intent'
  /** Android 12+ alarms & reminders (exact alarm) special access. */
  | 'exact-alarm'
  /** Do Not Disturb access / DND settings. */
  | 'dnd'
  /** Data Saver / unrestricted data. */
  | 'data-saver'
  /** Unused-app restrictions / hibernation ("Pause app activity if unused"). */
  | 'unused-app-restrictions'
  /** OEM manager app home screen (safe last resort before Settings). */
  | 'manager-home'
  /** Generic Settings root. */
  | 'settings';

export const PURPOSES: readonly Purpose[] = [
  'autostart',
  'battery',
  'battery-optimization',
  'battery-usage-detail',
  'background-activity',
  'app-launch',
  'sleeping-apps',
  'power-saver',
  'app-details',
  'notifications',
  'channel-notifications',
  'permissions',
  'full-screen-intent',
  'exact-alarm',
  'dnd',
  'data-saver',
  'unused-app-restrictions',
  'manager-home',
  'settings',
] as const;

/**
 * Typed intent extra. `bundle` nests further extras (Samsung
 * `:settings:show_fragment_args`). String values may contain placeholders.
 */
export type IntentExtra =
  | { key: string; type: 'string'; value: string }
  | { key: string; type: 'boolean'; value: boolean }
  | { key: string; type: 'int'; value: number }
  | { key: string; type: 'long'; value: number }
  | { key: string; type: 'string-array'; value: string[] }
  | { key: string; type: 'string-array-list'; value: string[] }
  | { key: string; type: 'bundle'; value: IntentExtra[] };

/**
 * Placeholders allowed in `data`, string extras and string-array extras.
 * Replaced at runtime: `{package}` = consuming app package name,
 * `{channelId}` = channel id when the fix targets a channel,
 * `{appLabel}` = the app's display label (additive v1.1; falls back to the package name).
 */
export const PLACEHOLDERS = ['{package}', '{channelId}', '{appLabel}'] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];

export interface IntentSpec {
  /** Intent action, e.g. "android.settings.APPLICATION_DETAILS_SETTINGS". */
  action?: string;
  /** Explicit component. At least one of action / component / launchPackage is required. */
  component?: { package: string; class: string };
  /** Launch intent of this package (PackageManager.getLaunchIntentForPackage). */
  launchPackage?: string;
  /** Data URI, e.g. "package:{package}" or "mobilemanager://function/entry/AutoStart". */
  data?: string;
  /** Intent categories, e.g. ["android.intent.category.DEFAULT"]. */
  categories?: string[];
  extras?: IntentExtra[];
  /**
   * Intent flag names (android.content.Intent.FLAG_*), e.g.
   * "FLAG_ACTIVITY_NEW_TASK". The runtime always adds NEW_TASK when it
   * launches from a non-Activity context.
   */
  flags?: string[];
}

/** Who/what vouches for a candidate. Every candidate has at least one. */
export interface SourceRef {
  /** Short name: "AutoStarter", "XXPermissions", "developer.android.com", "adb-observed". */
  name: string;
  url: string;
  /** ISO date the source was read. */
  retrieved?: string;
  note?: string;
}

/**
 * A real-device verification: only records of an intent actually opened
 * on a real device. Nothing else counts.
 */
export interface Verification {
  device: string;
  model?: string;
  rom: RomId;
  romVersion: string;
  sdk: number;
  /** ISO date. */
  date: string;
  /** Who verified: GitHub handle or "ci-device". */
  by: string;
  result: 'opened' | 'failed' | 'wrong-page';
  /** `adb shell dumpsys window | grep mCurrentFocus` result, when captured. */
  page?: string;
  note?: string;
}

export interface KnownFailure {
  /** e.g. "SecurityException", "ActivityNotFoundException", "opens-and-closes". */
  error: string;
  note?: string;
  source?: SourceRef;
}

/**
 * Restricted-action gate. A candidate with `requires` is only launched when
 * the matching config-plugin flag is ON (manifest meta-data present).
 */
export type RestrictedFlag =
  'batteryExemptionRequest' | 'fullScreenIntent' | 'exactAlarm';

export interface Candidate {
  /** Stable, dotted, unique within the dataset: "<maker>.<purpose>.<slug>". */
  id: string;
  purpose: Purpose;
  intent: IntentSpec;
  /** Does the screen open for THIS app ("app"), a list ("list"), or a home screen ("home")? */
  opensFor?: 'app' | 'list' | 'home';
  /** XXPermissions' page type: transparent pages can be re-checked at once. */
  transparent?: boolean;
  /** Restrict to these ROMs. Omitted = any ROM of the maker. */
  roms?: RomId[];
  /** Inclusive ROM version bounds, dotted numeric ("14", "2.0.100"). */
  minRom?: string;
  maxRom?: string;
  /** Inclusive Android API level bounds. */
  minSdk?: number;
  maxSdk?: number;
  /** MIUI/HyperOS region split. */
  region?: 'cn' | 'global';
  /** Needs a config-plugin flag (Play-policy restricted). */
  requires?: RestrictedFlag;
  /** Doc / code / observation sources. Minimum one. */
  sources: SourceRef[];
  /** Real-device evidence. Empty until opened on a device. */
  verified: Verification[];
  knownFailures?: KnownFailure[];
  notes?: string;
}

export interface MakerEntry {
  /** Display name, e.g. "Xiaomi". */
  name: string;
  /**
   * Lower-case (Locale.ROOT) Build.BRAND / Build.MANUFACTURER values that map
   * to this maker. Matching uses both.
   */
  aliases: { brands: string[]; manufacturers: string[] };
  /** ROMs this maker ships (used for ordering + docs only). */
  roms: RomId[];
  /**
   * Background-kill aggressiveness 0..5. Source: dontkillmyapp.com "award"
   * (CC-BY-4.0). Drives the "battery Optimized on aggressive OEMs" rule:
   * >= AGGRESSIVE_THRESHOLD is aggressive.
   */
  aggressiveness: number;
  aggressivenessSource?: SourceRef;
  /** dontkillmyapp.com vendor page. */
  dkmaUrl?: string;
  /** Ordered: first match wins at fix() time (after filtering by rom/sdk/region). */
  candidates: Candidate[];
  notes?: string;
}

export interface DatasetSignature {
  alg: 'ed25519';
  /** Identifies the public key (e.g. "rn-oss-2026-12"). */
  keyId: string;
  /** base64 ed25519 signature over canonicalJson(document without "signature"). */
  value: string;
}

export interface OemDataset {
  /** Must equal SCHEMA_VERSION for this reader. */
  schemaVersion: number;
  /** Semver of the data, e.g. "0.1.0". Refresh never accepts a lower version. */
  datasetVersion: string;
  /** ISO date-time. */
  generatedAt: string;
  /**
   * Optional ISO date-time (additive, contract v1.1). A remote copy past this
   * time is rejected ("rejected-expired") and the bundled data is used, so a
   * replayed old-but-validly-signed file cannot pin clients forever (tuf-js
   * freeze-attack rule). Covered by the signature.
   */
  expiresAt?: string;
  /** "CC-BY-4.0". */
  license: string;
  attribution: SourceRef[];
  /** Keyed by maker key: lower-case, no spaces ("xiaomi", "samsung", "aosp" is reserved). */
  makers: Record<string, MakerEntry>;
  /** Generic AOSP candidates, appended after maker candidates for every device. */
  aosp: { candidates: Candidate[] };
  /** Present only on signed (remote) datasets. */
  signature?: DatasetSignature;
}

/** Makers with aggressiveness >= this are "aggressive". */
export const AGGRESSIVE_THRESHOLD = 3;
