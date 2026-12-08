/**
 * Severity model + profile re-ranking (FROZEN CONTRACT, study A §6 item 7).
 *
 *   critical: notifications off, channel blocked, no GMS / no token
 *   high:     background Restricted, autostart likely off (boot-blocked
 *             heuristic), FSI denied for a calling/alarm app, exact alarm
 *             denied when the app uses exact triggers
 *   medium:   battery Optimized on aggressive OEMs, standby RARE/RESTRICTED,
 *             hibernation eligible, Data Saver
 *   low:      DnD active, app paused, bubbles
 *   info:     device facts
 *
 * Profiles shift severities by whole levels and are then clamped to
 * [info, critical]. A profile never changes `status`, only ranking.
 */
import type {
  Confidence,
  CustomProfile,
  DiagnosisItem,
  Profile,
  Severity,
  Status,
} from './contract';
import { SEVERITIES, SEVERITY_RANK } from './contract';

/**
 * Base severity of each runtime item when its status is "problem" (or
 * "unknown" for OEM items). Rules may lower/raise per device (e.g.
 * android.battery.optimized is medium only on aggressive OEMs, else low).
 */
export const BASE_SEVERITY: Readonly<Record<string, Severity>> = {
  'android.notifications.permission-denied': 'critical',
  'android.notifications.blocked': 'critical',
  'android.notifications.paused': 'low',
  'android.channel.blocked': 'critical',
  'android.channel.missing': 'high',
  'android.channel.low-importance': 'medium',
  'android.channel-group.blocked': 'critical',
  'android.battery.restricted': 'high',
  /** medium on aggressive OEMs (aggressiveness >= 3), low otherwise */
  'android.battery.optimized': 'medium',
  'android.battery.saver-on': 'low',
  'android.standby.bucket': 'medium',
  'android.hibernation.eligible': 'medium',
  'android.data-saver.restricted': 'medium',
  'android.process.killed': 'medium',
  'android.boot.autostart-blocked': 'high',
  'android.exact-alarm.denied': 'high',
  /** high only for calling/alarm (profile shift +2) */
  'android.fsi.denied': 'low',
  'android.dnd.active': 'low',
  'android.gms.unavailable': 'critical',
  'fcm.token.missing': 'critical',
  'fcm.priority.downgraded': 'medium',
  /** OEM items: medium on aggressive OEMs, low otherwise */
  'oem.autostart': 'medium',
  'oem.background-activity': 'medium',
  'oem.app-launch': 'medium',
  'oem.sleeping-apps': 'medium',
  'oem.battery': 'medium',
  'oem.miui.optimization-off': 'low',
  'oem.sony.stamina': 'medium',
  'ios.notifications.denied': 'critical',
  'ios.notifications.not-determined': 'high',
  'ios.notifications.provisional': 'medium',
  'ios.alerts.disabled': 'high',
  'ios.alert-style.none': 'medium',
  'ios.sound.disabled': 'low',
  'ios.badge.disabled': 'low',
  'ios.lockscreen.disabled': 'medium',
  'ios.notification-center.disabled': 'medium',
  'ios.time-sensitive.disabled': 'low',
  'ios.critical-alerts.disabled': 'info',
  'ios.scheduled-summary.enabled': 'medium',
  /** medium when usesSilentPush, low otherwise */
  'ios.background-refresh.disabled': 'medium',
  'ios.low-power-mode.on': 'low',
  'ios.focus.active': 'low',
  'apns.registration.missing': 'critical',
  'device.info': 'info',
};

/**
 * Built-in profile weights (severity shifts). Keys: exact id or "prefix.*".
 * A profile raises the items its use case depends on and lowers the rest.
 */
export const PROFILE_WEIGHTS: Readonly<
  Record<Profile, Readonly<Record<string, number>>>
> = {
  'chat': {
    'fcm.priority.downgraded': 1,
    'android.channel.low-importance': 1,
    'android.exact-alarm.denied': -1,
  },
  'calling': {
    'android.fsi.denied': 2,
    'android.dnd.active': 1,
    'android.battery.*': 1,
    'android.standby.bucket': 1,
    'oem.*': 1,
    'fcm.priority.downgraded': 1,
    'android.channel.low-importance': 1,
    'ios.time-sensitive.disabled': 1,
    'ios.focus.active': 1,
    'ios.alert-style.none': 1,
    'android.exact-alarm.denied': -1,
  },
  'alarm': {
    'android.exact-alarm.denied': 1,
    'android.fsi.denied': 2,
    'android.dnd.active': 1,
    'android.battery.*': 1,
    'oem.*': 1,
    'android.boot.autostart-blocked': 1,
    'ios.critical-alerts.disabled': 2,
    'ios.time-sensitive.disabled': 1,
    'ios.focus.active': 1,
    'fcm.priority.downgraded': -1,
  },
  'delivery-orders': {
    'android.channel.low-importance': 1,
    'android.battery.*': 1,
    'oem.*': 1,
    'fcm.priority.downgraded': 1,
    'ios.time-sensitive.disabled': 1,
    'ios.scheduled-summary.enabled': 1,
    'ios.alert-style.none': 1,
    'android.exact-alarm.denied': -1,
  },
  'reminders': {
    'ios.scheduled-summary.enabled': 1,
    'ios.time-sensitive.disabled': 1,
    'android.boot.autostart-blocked': 1,
    'fcm.priority.downgraded': -1,
  },
  'marketing': {
    'android.battery.*': -1,
    'android.standby.bucket': -1,
    'oem.*': -1,
    'android.fsi.denied': -2,
    'android.exact-alarm.denied': -2,
    'fcm.priority.downgraded': -1,
    'android.dnd.active': -1,
    'ios.time-sensitive.disabled': -1,
    'ios.scheduled-summary.enabled': -1,
    'ios.focus.active': -1,
    'android.process.killed': -1,
  },
};

export function clampSeverity(rank: number): Severity {
  const r = Math.max(0, Math.min(4, Math.round(rank)));
  return SEVERITIES.find((s) => SEVERITY_RANK[s] === r) ?? 'info';
}

export function shiftSeverity(s: Severity, by: number): Severity {
  return clampSeverity(SEVERITY_RANK[s] + by);
}

/**
 * Resolve the shift for an id: exact key wins, then the longest matching
 * "prefix.*" key. Returns 0 when nothing matches.
 */
export function weightFor(
  id: string,
  weights: Readonly<Record<string, number>>
): number {
  if (Object.prototype.hasOwnProperty.call(weights, id)) {
    return weights[id] ?? 0;
  }
  let best: { len: number; value: number } | null = null;
  for (const [key, value] of Object.entries(weights)) {
    if (!key.endsWith('.*')) {
      continue;
    }
    const prefix = key.slice(0, -1); // keep the trailing "."
    if (id.startsWith(prefix) && (!best || prefix.length > best.len)) {
      best = { len: prefix.length, value };
    }
  }
  return best ? best.value : 0;
}

/** Merge a built-in or custom profile into one weight table. */
export function resolveWeights(profile: Profile | CustomProfile | undefined): {
  name: string | null;
  weights: Record<string, number>;
} {
  if (!profile) {
    return { name: null, weights: {} };
  }
  if (typeof profile === 'string') {
    return { name: profile, weights: { ...PROFILE_WEIGHTS[profile] } };
  }
  const base = profile.base ? PROFILE_WEIGHTS[profile.base] : {};
  return {
    name: profile.name ?? 'custom',
    weights: { ...base, ...profile.weights },
  };
}

/** Apply profile re-ranking to one item (returns a new item). */
export function rankItem(
  item: DiagnosisItem,
  weights: Readonly<Record<string, number>>
): DiagnosisItem {
  const shift = weightFor(item.id, weights);
  return { ...item, severity: shiftSeverity(item.baseSeverity, shift) };
}

const STATUS_ORDER: Readonly<Record<Status, number>> = {
  problem: 0,
  unknown: 1,
  ok: 2,
  not_applicable: 3,
};
const CONFIDENCE_ORDER: Readonly<Record<Confidence, number>> = {
  certain: 0,
  likely: 1,
  heuristic: 2,
};

/** Problems first, then severity (desc), confidence, id, subject. */
export function compareItems(a: DiagnosisItem, b: DiagnosisItem): number {
  return (
    STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
    SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
    CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence] ||
    a.id.localeCompare(b.id) ||
    (a.subject ?? '').localeCompare(b.subject ?? '')
  );
}

/** Penalty points per severity for a "problem" item. */
export const SCORE_PENALTY: Readonly<Record<Severity, number>> = {
  critical: 40,
  high: 20,
  medium: 8,
  low: 3,
  info: 0,
};

/**
 * Score 0..100. problem: full penalty (x0.5 when confidence is heuristic);
 * unknown: x0.25 (0 when the user attested true); ok / not_applicable: 0.
 */
export function scoreItems(items: readonly DiagnosisItem[]): number {
  let penalty = 0;
  for (const it of items) {
    const p = SCORE_PENALTY[it.severity];
    if (it.status === 'problem') {
      penalty += it.confidence === 'heuristic' ? p * 0.5 : p;
    } else if (it.status === 'unknown' && it.attested?.value !== true) {
      penalty += p * 0.25;
    }
  }
  return Math.max(0, Math.round(100 - penalty));
}
