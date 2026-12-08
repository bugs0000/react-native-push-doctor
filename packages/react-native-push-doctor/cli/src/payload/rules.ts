/**
 * Push payload rules (FCM v1 / android_v2 / firebase-admin / legacy, APNs, Expo).
 * Usable in server CI: `react-native-push-doctor lint-payload message.json`.
 */
import type { Finding, Location, Profile, Severity } from '../types';
import type { RuleDef } from '../rules/define';
import { get, keyOf, type NormalizedMessage } from './normalize';

export interface PayloadContext {
  file: string;
  text: string;
  messages: NormalizedMessage[];
  positions: Map<string, { line: number; column: number }>;
  profiles: Profile[];
}

type R = RuleDef<PayloadContext>;

const MAX_FCM_BYTES = 4096;
const MAX_APNS_BYTES = 4096;
const MAX_APNS_VOIP_BYTES = 5120;
const MAX_FCM_TTL_S = 2419200; // 28 days
const INTERRUPTION_LEVELS = ['passive', 'active', 'time-sensitive', 'critical'];
const PUSH_TYPES = [
  'alert',
  'background',
  'location',
  'voip',
  'complication',
  'fileprovider',
  'mdm',
  'liveactivity',
  'pushtotalk',
  'widgets',
  'controls',
  'accessory',
];

export function loc(ctx: PayloadContext, pointer: string): Location {
  let p = pointer;
  for (;;) {
    const pos = ctx.positions.get(p);
    if (pos) return { file: ctx.file, line: pos.line, column: pos.column };
    if (!p) return { file: ctx.file };
    p = p.slice(0, p.lastIndexOf('/'));
  }
}

const bytes = (v: unknown) =>
  Buffer.byteLength(JSON.stringify(v ?? {}), 'utf8');
const isFcm = (m: NormalizedMessage) =>
  m.format === 'fcm-v1' || m.format === 'fcm-admin';
const hdr = (
  h: Record<string, string> | undefined,
  name: string
): string | undefined => {
  if (!h) return undefined;
  const k = Object.keys(h).find((x) => x.toLowerCase() === name);
  return k == null ? undefined : String(h[k]);
};
const apsHasAlert = (aps: Record<string, any> | undefined) =>
  !!aps && aps.alert != null && aps.alert !== '';
const apsVisible = (aps: Record<string, any> | undefined) =>
  !!aps && (apsHasAlert(aps) || aps.sound != null || aps.badge != null);
const contentAvailable = (aps: Record<string, any> | undefined) => {
  const v = get(aps, 'content-available', 'contentAvailable');
  return v === 1 || v === true || v === '1';
};

function each(
  ctx: PayloadContext,
  fn: (m: NormalizedMessage, prefix: string) => Finding | Finding[] | undefined
): Finding[] {
  const out: Finding[] = [];
  const multi = ctx.messages.length > 1;
  for (const m of ctx.messages) {
    const r = fn(m, multi ? `[${m.base || '/'}] ` : '');
    if (Array.isArray(r)) out.push(...r);
    else if (r) out.push(r);
  }
  return out;
}

function f(
  rule: R,
  m: NormalizedMessage,
  ctx: PayloadContext,
  pointer: string,
  message: string,
  extra: Partial<Finding> = {}
): Finding {
  return {
    ruleId: rule.id,
    severity: extra.severity ?? rule.defaultSeverity,
    confidence: extra.confidence ?? 'high',
    subject: `${m.base}|${pointer}`,
    message,
    location: loc(ctx, pointer),
    ...extra,
  };
}

const base = (
  id: string,
  title: string,
  sev: Severity,
  sourceKeys: string[],
  description: string,
  fixHint: string,
  platform: 'android' | 'ios' | 'both' = 'both'
) => ({
  id,
  title,
  category: 'payload' as const,
  platform,
  scope: 'payload' as const,
  defaultSeverity: sev,
  sourceKeys,
  description,
  fixHint,
});

// ----------------------------------------------------------------------------
export const unknownFormat: R = {
  ...base(
    'payload.format.unknown',
    'Payload format not recognised',
    'high',
    ['fcm-v1-ref'],
    'The file is not an FCM v1 request/Message, firebase-admin Message, APNs request, or Expo push message, so nothing could be checked.',
    'Pass an FCM v1 body ({ "message": { ... } }), an APNs body ({ "aps": { ... } } or { "headers", "payload" }), or Expo messages.'
  ),
  check: (ctx) =>
    each(ctx, (m) =>
      m.format === 'unknown'
        ? f(
            unknownFormat,
            m,
            ctx,
            m.base,
            'Could not detect FCM v1, APNs or Expo payload format.'
          )
        : undefined
    ),
};

export const legacyApi: R = {
  ...base(
    'payload.fcm.legacy-api',
    'Legacy FCM HTTP API payload',
    'critical',
    ['fcm-legacy-shutdown', 'fcm-v1-ref'],
    'Payloads with `to` / `registration_ids` / top-level `priority` are for the legacy FCM HTTP API, which Google has shut down. Use the HTTP v1 API (`message.token`, `message.android.priority`).',
    'Migrate to FCM HTTP v1: POST https://fcm.googleapis.com/v1/projects/<id>/messages:send with { "message": { "token": ..., "android": { "priority": "HIGH" } } }.',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) =>
      m.format === 'fcm-legacy'
        ? f(
            legacyApi,
            m,
            ctx,
            m.base,
            'This is a legacy FCM HTTP payload (to/registration_ids); the legacy API no longer accepts requests.'
          )
        : undefined
    ),
};

export const v1AndV2: R = {
  ...base(
    'payload.fcm.android-and-android-v2',
    'Both android and android_v2 set',
    'critical',
    ['fcm-v2-exclusive', 'fcm-v2'],
    'FCM v2 (`android_v2`) and the v1 `android` block are mutually exclusive; a message with both is rejected.',
    'Send either android (v1) or android_v2, not both.',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) =>
      isFcm(m) && m.android && m.androidV2
        ? f(
            v1AndV2,
            m,
            ctx,
            m.androidV2.pointer,
            'Message sets both android and android_v2; FCM rejects it.'
          )
        : undefined
    ),
};

export const v2Type: R = {
  ...base(
    'payload.fcm.android-v2-type',
    'android_v2 needs exactly one message type',
    'high',
    ['fcm-v2'],
    'An FCM v2 `android_v2` block carries exactly one of `remote_notification` (user-visible, delivered in Doze) or `background_sync` (may be throttled); priority is implied by the type.',
    'Use remote_notification for anything the user sees, background_sync for silent sync.',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (!m.androidV2) return undefined;
      const v = m.androidV2.value;
      const types = ['remote_notification', 'background_sync'].filter(
        (k) => k in v
      );
      const out: Finding[] = [];
      if (types.length !== 1) {
        out.push(
          f(
            v2Type,
            m,
            ctx,
            m.androidV2.pointer,
            types.length
              ? `android_v2 sets ${types.join(' and ')}; exactly one is allowed.`
              : 'android_v2 has neither remote_notification nor background_sync.'
          )
        );
      }
      if ('priority' in v)
        out.push(
          f(
            v2Type,
            m,
            ctx,
            `${m.androidV2.pointer}/priority`,
            'android_v2 does not take a priority; the message type implies it.',
            { severity: 'medium' }
          )
        );
      return out;
    }),
};

export const targetMissing: R = {
  ...base(
    'payload.fcm.target-missing',
    'FCM message has no token, topic or condition',
    'high',
    ['fcm-v1-ref'],
    'An FCM v1 `Message` must have exactly one target: `token`, `topic` or `condition`.',
    'Set message.token (or topic/condition).',
    'both'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (!isFcm(m)) return undefined;
      const n = ['token', 'topic', 'condition'].filter(
        (k) => k in m.raw
      ).length;
      if (n === 1) return undefined;
      return f(
        targetMissing,
        m,
        ctx,
        m.base,
        n === 0
          ? 'No token, topic or condition: FCM cannot route this message.'
          : 'More than one of token/topic/condition is set; exactly one is allowed.'
      );
    }),
};

export const dataNotString: R = {
  ...base(
    'payload.fcm.data-not-string',
    'FCM data values must be strings',
    'critical',
    ['fcm-reserved-keys'],
    'In FCM v1 `data` is a map<string, string>. Numbers, booleans or nested objects make the request fail with INVALID_ARGUMENT; stringify them (JSON.stringify for objects).',
    'Convert every data value to a string.',
    'both'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (
        !(isFcm(m) || m.format === 'fcm-legacy') ||
        !m.data ||
        m.format === 'fcm-legacy'
      )
        return undefined;
      return Object.entries(m.data)
        .filter(([, v]) => typeof v !== 'string')
        .map(([k, v]) =>
          f(
            dataNotString,
            m,
            ctx,
            `${m.dataPointer}/${k}`,
            `data.${k} is ${Array.isArray(v) ? 'an array' : v === null ? 'null' : typeof v}; FCM v1 only accepts string values.`
          )
        );
    }),
};

export const reservedKey: R = {
  ...base(
    'payload.fcm.reserved-data-key',
    'Reserved key in FCM data',
    'critical',
    ['fcm-reserved-keys'],
    'FCM rejects data keys that are reserved words (`from`, `message_type`) or start with `google.` or `gcm.` (including `gcm.notification.`).',
    'Rename the key.',
    'both'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (!isFcm(m) || !m.data) return undefined;
      return Object.keys(m.data)
        .filter(
          (k) =>
            k === 'from' || k === 'message_type' || /^(google|gcm)\./.test(k)
        )
        .map((k) =>
          f(
            reservedKey,
            m,
            ctx,
            `${m.dataPointer}/${k}`,
            `data key "${k}" is reserved by FCM.`
          )
        );
    }),
};

export const fcmSize: R = {
  ...base(
    'payload.fcm.size',
    'FCM payload over 4096 bytes',
    'critical',
    ['fcm-payload-size'],
    'FCM limits the notification + data payload to 4096 bytes; larger messages are rejected.',
    'Send an id and fetch the content in the app.',
    'both'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (!isFcm(m) && m.format !== 'expo') return undefined;
      const size =
        bytes(m.data) + bytes(m.notification) + bytes(m.android?.notification);
      return size > MAX_FCM_BYTES
        ? f(
            fcmSize,
            m,
            ctx,
            m.base,
            `notification + data is about ${size} bytes (limit ${MAX_FCM_BYTES}).`,
            { confidence: 'medium', evidence: { bytes: size } }
          )
        : undefined;
    }),
};

export const highDataOnly: R = {
  ...base(
    'payload.fcm.high-priority-data-only',
    'High priority data-only message',
    'medium',
    ['fcm-priority'],
    'FCM deprioritises high-priority messages that do not result in a user-visible notification. A data-only HIGH message is only fine when the app always shows a notification for it (incoming call, chat message).',
    'Add a notification block, or use NORMAL priority for silent sync; with FCM v2 use background_sync.',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (!m.android || m.android.priorityNorm !== 'high') return undefined;
      if (m.notification || m.android.notification) return undefined;
      const calling =
        ctx.profiles.includes('calling') || ctx.profiles.includes('chat');
      return f(
        highDataOnly,
        m,
        ctx,
        m.android.priorityPointer,
        `High priority without a notification: FCM may deprioritise this app's messages unless it always displays one${calling ? ' (OK for incoming calls/chat if you always post a notification)' : ''}.`,
        {
          severity: calling ? 'low' : 'medium',
        }
      );
    }),
};

export const ttlZeroNormal: R = {
  ...base(
    'payload.android.ttl-zero-normal-priority',
    'ttl 0 with normal priority',
    'medium',
    ['fcm-ttl'],
    'A message with ttl 0 that is not high priority is dropped if the device is in Doze, so it may never arrive.',
    'Use a non-zero ttl, or high priority for time-critical messages.',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) =>
      m.android &&
      m.android.ttlSeconds === 0 &&
      m.android.priorityNorm !== 'high'
        ? f(
            ttlZeroNormal,
            m,
            ctx,
            m.android.ttlPointer,
            'ttl is 0 and priority is not high: devices in Doze will likely never receive it.'
          )
        : undefined
    ),
};

export const ttlInvalid: R = {
  ...base(
    'payload.fcm.ttl-invalid',
    'Invalid or too long FCM ttl',
    'high',
    ['fcm-ttl-max'],
    'FCM ttl is at most 28 days (2419200 s). In the v1 REST API it is a Duration string such as "3600s"; in firebase-admin it is a number of milliseconds.',
    'Use "<seconds>s" (REST) or milliseconds (firebase-admin), at most 28 days.',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (!m.android || m.android.ttlRaw == null || m.format === 'expo')
        return undefined;
      if (m.android.ttlSeconds == null)
        return f(
          ttlInvalid,
          m,
          ctx,
          m.android.ttlPointer,
          `ttl ${JSON.stringify(m.android.ttlRaw)} is not a valid duration (expected e.g. "3600s").`
        );
      if (m.android.ttlSeconds > MAX_FCM_TTL_S)
        return f(
          ttlInvalid,
          m,
          ctx,
          m.android.ttlPointer,
          `ttl is ${m.android.ttlSeconds}s; the maximum is ${MAX_FCM_TTL_S}s (28 days).`
        );
      if (m.style === 'rest' && typeof m.android.ttlRaw === 'number')
        return f(
          ttlInvalid,
          m,
          ctx,
          m.android.ttlPointer,
          'ttl is a number; the REST API expects a Duration string like "3600s".',
          { severity: 'medium' }
        );
      return undefined;
    }),
};

export const priorityInvalid: R = {
  ...base(
    'payload.android.priority-invalid',
    'Invalid Android priority value',
    'high',
    ['fcm-v1-ref'],
    'FCM v1 `android.priority` is `HIGH` or `NORMAL` (firebase-admin: `high`/`normal`); Expo uses `default`, `normal` or `high`.',
    'Use HIGH or NORMAL.',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) =>
      m.android?.priorityNorm === 'invalid'
        ? f(
            priorityInvalid,
            m,
            ctx,
            m.android.priorityPointer,
            `priority ${JSON.stringify(m.android.priority)} is not valid.`
          )
        : undefined
    ),
};

export const noChannel: R = {
  ...base(
    'payload.android.channel-missing',
    'Notification without an Android channel id',
    'low',
    ['fcm-default-channel'],
    'On Android 8+, a notification without a channel id goes to the default channel from the manifest meta-data, or a generic fallback channel the user cannot control separately.',
    'Set android.notification.channel_id (Expo: channelId).',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (!(m.notification || m.android?.notification)) return undefined;
      if (m.android?.channelId) return undefined;
      if (m.format === 'fcm-legacy' || m.format === 'apns') return undefined;
      return f(
        noChannel,
        m,
        ctx,
        m.android?.pointer ?? m.base,
        'No Android channel id; the default/fallback channel will be used.'
      );
    }),
};

export const analyticsLabel: R = {
  ...base(
    'payload.fcm.analytics-label-missing',
    'No fcm_options.analytics_label',
    'info',
    ['fcm-delivery'],
    'An `analytics_label` lets you split FCM delivery data (Aggregated Delivery Data API, BigQuery export) by campaign or message type.',
    'Set fcm_options.analytics_label.',
    'android'
  ),
  check: (ctx) =>
    each(ctx, (m) =>
      isFcm(m) && !get(m.fcmOptions, 'analytics_label', 'analyticsLabel')
        ? f(
            analyticsLabel,
            m,
            ctx,
            m.base,
            'No fcm_options.analytics_label; delivery reports cannot be split by message type.'
          )
        : undefined
    ),
};

export const collapseKey: R = {
  ...base(
    'payload.fcm.collapse-key-limit',
    'FCM keeps at most 4 collapse keys per device',
    'info',
    ['fcm-collapse'],
    'FCM stores at most four different collapse keys per device at a time; with more, which message is kept is not guaranteed.',
    'Use a small, fixed set of collapse keys.',
    'android'
  ),
  check: (ctx) => {
    const keys = new Set(
      ctx.messages.map((m) => m.android?.collapseKey).filter(Boolean)
    );
    if (keys.size <= 4) return [];
    const m = ctx.messages[0]!;
    return [
      f(
        collapseKey,
        m,
        ctx,
        m.base,
        `${keys.size} different collapse keys; FCM keeps at most 4 per device.`
      ),
    ];
  },
};

// --- APNs ------------------------------------------------------------------------

export const pushTypeMissing: R = {
  ...base(
    'payload.apns.push-type-missing',
    'apns-push-type header missing or invalid',
    'high',
    ['apns-headers'],
    'APNs requires an `apns-push-type` header that matches the payload (alert, background, voip, ...); a missing or wrong value can cause errors, delays or drops.',
    'Send apns-push-type: alert for visible notifications, background for content-available only.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      const a = m.apns;
      if (!a || !a.headersGiven) return undefined;
      const t = hdr(a.headers, 'apns-push-type');
      if (t == null)
        return m.format === 'apns'
          ? f(
              pushTypeMissing,
              m,
              ctx,
              a.headersPointer,
              'No apns-push-type header.'
            )
          : undefined;
      if (!PUSH_TYPES.includes(t))
        return f(
          pushTypeMissing,
          m,
          ctx,
          a.headersPointer,
          `apns-push-type "${t}" is not a valid push type.`
        );
      return undefined;
    }),
};

export const pushTypeMismatch: R = {
  ...base(
    'payload.apns.push-type-mismatch',
    'apns-push-type does not match the payload',
    'high',
    ['apns-headers'],
    'A `background` push must not contain alert/sound/badge, and an `alert` push must contain an alert, sound or badge. APNs may reject, delay or drop mismatched pushes.',
    'Match apns-push-type to the aps content.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      const a = m.apns;
      if (!a || !a.aps) return undefined;
      const t = hdr(a.headers, 'apns-push-type');
      if (t === 'background' && apsVisible(a.aps))
        return f(
          pushTypeMismatch,
          m,
          ctx,
          a.headersPointer,
          'apns-push-type is background but aps has alert/sound/badge.'
        );
      if (t === 'alert' && !apsVisible(a.aps) && contentAvailable(a.aps))
        return f(
          pushTypeMismatch,
          m,
          ctx,
          a.headersPointer,
          'apns-push-type is alert but aps only has content-available; use background with priority 5.'
        );
      return undefined;
    }),
};

export const bgPriority10: R = {
  ...base(
    'payload.apns.background-priority-10',
    'Background push with apns-priority 10',
    'critical',
    ['apns-headers', 'apns-bg-updates'],
    'Background (content-available only) notifications must use `apns-priority: 5`; Apple documents priority 10 for background pushes as an error.',
    'Send apns-priority: 5 with apns-push-type: background.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      const a = m.apns;
      if (!a || !a.aps) return undefined;
      const t = hdr(a.headers, 'apns-push-type');
      const bg =
        t === 'background' ||
        (t == null && contentAvailable(a.aps) && !apsVisible(a.aps));
      if (!bg) return undefined;
      const prio = hdr(a.headers, 'apns-priority');
      if (prio === '10')
        return f(
          bgPriority10,
          m,
          ctx,
          a.headersPointer,
          'Background push with apns-priority 10; Apple requires 5.'
        );
      if (prio == null && m.format === 'apns' && a.headersGiven)
        return f(
          bgPriority10,
          m,
          ctx,
          a.headersPointer,
          'Background push without apns-priority; APNs defaults to 10, which is an error for background pushes.',
          { severity: 'high' }
        );
      return undefined;
    }),
};

export const mutableNoAlert: R = {
  ...base(
    'payload.apns.mutable-content-without-alert',
    'mutable-content without an alert',
    'medium',
    ['nse'],
    'A Notification Service Extension only runs for pushes that show an alert (title/subtitle/body) and set `mutable-content: 1`; silent or sound/badge-only pushes are never modified.',
    'Add an alert, or drop mutable-content.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      const aps = m.apns?.aps;
      const mc = get(aps, 'mutable-content', 'mutableContent');
      if (!aps || !(mc === 1 || mc === true) || apsHasAlert(aps))
        return undefined;
      return f(
        mutableNoAlert,
        m,
        ctx,
        `${m.apns!.apsPointer}/${keyOf(aps, 'mutable-content', 'mutableContent')}`,
        'mutable-content is set but there is no alert, so the Notification Service Extension will not run.'
      );
    }),
};

export const interruptionLevel: R = {
  ...base(
    'payload.apns.interruption-level',
    'Invalid interruption-level or critical alert without critical sound',
    'high',
    ['apns-payload'],
    '`aps.interruption-level` is one of passive, active, time-sensitive, critical. `critical` also needs a `sound` dictionary with `critical: 1` and the Critical Alerts entitlement; `time-sensitive` needs the Time Sensitive entitlement.',
    'Use a valid level; for critical add "sound": { "critical": 1, "name": "default", "volume": 1.0 }.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      const aps = m.apns?.aps;
      const lvl = aps
        ? get(aps, 'interruption-level', 'interruptionLevel')
        : m.format === 'expo'
          ? m.raw.interruptionLevel
          : undefined;
      if (lvl == null) return undefined;
      const ptr = aps
        ? `${m.apns!.apsPointer}/${keyOf(aps, 'interruption-level', 'interruptionLevel')}`
        : `${m.base}/interruptionLevel`;
      if (!INTERRUPTION_LEVELS.includes(String(lvl)))
        return f(
          interruptionLevel,
          m,
          ctx,
          ptr,
          `interruption-level "${lvl}" is not one of ${INTERRUPTION_LEVELS.join(', ')}.`
        );
      if (lvl === 'critical' && aps) {
        const s = aps.sound;
        if (!(
          s &&
          typeof s === 'object' &&
          (s.critical === 1 || s.critical === true)
        )) {
          return f(
            interruptionLevel,
            m,
            ctx,
            ptr,
            'interruption-level is critical but sound is not a dictionary with critical: 1.'
          );
        }
      }
      return undefined;
    }),
};

export const collapseIdLength: R = {
  ...base(
    'payload.apns.collapse-id-too-long',
    'apns-collapse-id longer than 64 bytes',
    'high',
    ['apns-headers'],
    'The `apns-collapse-id` header must not exceed 64 bytes.',
    'Shorten the collapse id.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      const id = hdr(m.apns?.headers, 'apns-collapse-id');
      return id != null && Buffer.byteLength(id, 'utf8') > 64
        ? f(
            collapseIdLength,
            m,
            ctx,
            m.apns!.headersPointer,
            `apns-collapse-id is ${Buffer.byteLength(id, 'utf8')} bytes (max 64).`
          )
        : undefined;
    }),
};

export const apnsSize: R = {
  ...base(
    'payload.apns.size',
    'APNs payload too large',
    'critical',
    ['apns-headers'],
    'APNs payloads are limited to 4096 bytes (5120 bytes for VoIP); larger pushes are rejected with PayloadTooLarge.',
    'Send an id and fetch the content in the app or NSE.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      if (!m.apns?.payload) return undefined;
      const voip = hdr(m.apns.headers, 'apns-push-type') === 'voip';
      const limit = voip ? MAX_APNS_VOIP_BYTES : MAX_APNS_BYTES;
      const size = bytes(m.apns.payload);
      return size > limit
        ? f(
            apnsSize,
            m,
            ctx,
            m.apns.pointer,
            `APNs payload is ${size} bytes (limit ${limit}).`,
            { evidence: { bytes: size, limit } }
          )
        : undefined;
    }),
};

export const relevanceScore: R = {
  ...base(
    'payload.apns.relevance-score-range',
    'relevance-score outside 0-1',
    'low',
    ['apns-payload'],
    '`aps.relevance-score` is a number between 0 and 1 used to pick the featured notification in a summary.',
    'Use a value from 0 to 1.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      const aps = m.apns?.aps;
      const v = get(aps, 'relevance-score', 'relevanceScore');
      return v != null && !(typeof v === 'number' && v >= 0 && v <= 1)
        ? f(
            relevanceScore,
            m,
            ctx,
            `${m.apns!.apsPointer}/${keyOf(aps, 'relevance-score', 'relevanceScore')}`,
            `relevance-score ${JSON.stringify(v)} is not between 0 and 1.`
          )
        : undefined;
    }),
};

export const contentAvailableValue: R = {
  ...base(
    'payload.apns.content-available-value',
    'content-available should be 1',
    'medium',
    ['apns-bg-updates'],
    'In a raw APNs payload, background updates use `"content-available": 1` (the number 1).',
    'Use "content-available": 1.',
    'ios'
  ),
  check: (ctx) =>
    each(ctx, (m) => {
      const aps = m.apns?.aps;
      if (!aps || m.format !== 'apns' || !('content-available' in aps))
        return undefined;
      return aps['content-available'] === 1
        ? undefined
        : f(
            contentAvailableValue,
            m,
            ctx,
            `${m.apns!.apsPointer}/content-available`,
            `content-available is ${JSON.stringify(aps['content-available'])}; APNs expects 1.`
          );
    }),
};

export const payloadRules: R[] = [
  unknownFormat,
  legacyApi,
  v1AndV2,
  v2Type,
  targetMissing,
  dataNotString,
  reservedKey,
  fcmSize,
  highDataOnly,
  ttlZeroNormal,
  ttlInvalid,
  priorityInvalid,
  noChannel,
  analyticsLabel,
  collapseKey,
  pushTypeMissing,
  pushTypeMismatch,
  bgPriority10,
  mutableNoAlert,
  interruptionLevel,
  collapseIdLength,
  apnsSize,
  relevanceScore,
  contentAvailableValue,
];
