/**
 * Detects the payload dialect and normalises it so payload rules read one shape:
 *  - FCM HTTP v1 REST body ({ message: {...} }) or a bare v1 Message
 *  - firebase-admin Message (camelCase, ttl in ms)
 *  - legacy FCM HTTP ({ to | registration_ids, ... }) - shut down
 *  - raw APNs ({ headers?, payload|body: { aps } } or { aps })
 *  - Expo push message(s) ({ to: "ExponentPushToken[...]", ... }, or an array)
 */

export type PayloadFormat =
  'fcm-v1' | 'fcm-admin' | 'fcm-legacy' | 'apns' | 'expo' | 'unknown';

type Obj = Record<string, any>;

export interface NormalizedMessage {
  format: PayloadFormat;
  /** JSON pointer of the message object inside the file. */
  base: string;
  raw: Obj;
  target?: string;
  /** Top-level notification block (FCM) or title/body (Expo). */
  notification?: Obj;
  data?: Obj;
  dataPointer?: string;
  android?: {
    pointer: string;
    priority?: string;
    priorityPointer: string;
    /** 'high' | 'normal' | undefined (unset) | 'invalid' */
    priorityNorm?: 'high' | 'normal' | 'invalid';
    ttlRaw?: unknown;
    ttlSeconds?: number;
    ttlPointer: string;
    collapseKey?: string;
    notification?: Obj;
    channelId?: string;
  };
  androidV2?: { pointer: string; value: Obj };
  apns?: {
    pointer: string;
    headers?: Record<string, string>;
    headersPointer: string;
    /** True when the dialect sends explicit headers (raw APNs with a headers block, FCM apns.headers). */
    headersGiven: boolean;
    aps?: Obj;
    apsPointer: string;
    payload?: Obj;
  };
  fcmOptions?: Obj;
  /** Which naming style was detected (affects ttl units). */
  style: 'rest' | 'admin' | 'legacy' | 'expo' | 'apns';
}

const isObj = (v: unknown): v is Obj =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const isExpoToken = (t: unknown) =>
  typeof t === 'string' && /^(Exponent|Expo)PushToken\[/.test(t);

export function get(o: Obj | undefined, ...keys: string[]): any {
  if (!o) return undefined;
  for (const k of keys) if (k in o) return o[k];
  return undefined;
}
export function keyOf(o: Obj | undefined, ...keys: string[]): string {
  if (o) for (const k of keys) if (k in o) return k;
  return keys[0]!;
}

/** Parse a protobuf Duration string ("3.5s") or number of seconds. */
export function durationSeconds(v: unknown): number | undefined {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return undefined;
  const m = /^(\d+)(\.\d{1,9})?s$/.exec(v);
  return m ? parseFloat(m[1]! + (m[2] ?? '')) : undefined;
}

export function normalize(value: unknown): NormalizedMessage[] {
  if (Array.isArray(value)) {
    return value.flatMap((v, i) => (isObj(v) ? [one(v, `/${i}`)] : []));
  }
  if (!isObj(value))
    return [{ format: 'unknown', base: '', raw: {}, style: 'rest' }];
  return [one(value, '')];
}

function one(o: Obj, base: string): NormalizedMessage {
  if (isObj(o.message)) return fcm(o.message, `${base}/message`);
  if (isObj(o.aps)) return apns(o, base, undefined, base);
  if (isObj(o.headers) && (isObj(o.payload) || isObj(o.body))) {
    const pk = isObj(o.payload) ? 'payload' : 'body';
    return apns(o[pk], `${base}/${pk}`, o.headers, base);
  }
  const to = o.to;
  if (isExpoToken(to) || (Array.isArray(to) && to.some(isExpoToken)))
    return expo(o, base);
  if ('to' in o || 'registration_ids' in o) return legacy(o, base);
  if (
    'token' in o ||
    'topic' in o ||
    'condition' in o ||
    'android' in o ||
    'apns' in o ||
    'android_v2' in o ||
    'notification' in o ||
    'data' in o
  ) {
    return fcm(o, base);
  }
  return { format: 'unknown', base, raw: o, style: 'rest' };
}

function normPriority(p: unknown): 'high' | 'normal' | 'invalid' | undefined {
  if (p == null) return undefined;
  const s = String(p).toLowerCase();
  if (s === 'high' || s === '10') return 'high';
  if (s === 'normal' || s === '5' || s === 'default') return 'normal';
  return 'invalid';
}

function fcm(m: Obj, base: string): NormalizedMessage {
  const a: Obj | undefined = isObj(m.android) ? m.android : undefined;
  const camel =
    (a &&
      ('collapseKey' in a ||
        'restrictedPackageName' in a ||
        typeof a.ttl === 'number' ||
        (isObj(a.notification) && 'channelId' in a.notification))) ||
    (isObj(m.apns) &&
      isObj(m.apns.payload) &&
      isObj(m.apns.payload.aps) &&
      ('contentAvailable' in m.apns.payload.aps ||
        'mutableContent' in m.apns.payload.aps)) ||
    'fcmOptions' in m;
  const style = camel ? 'admin' : 'rest';
  const ap = `${base}/android`;
  const out: NormalizedMessage = {
    format: camel ? 'fcm-admin' : 'fcm-v1',
    base,
    raw: m,
    style,
    target: m.token ?? m.topic ?? m.condition,
    notification: isObj(m.notification) ? m.notification : undefined,
    data: isObj(m.data) ? m.data : undefined,
    dataPointer: `${base}/data`,
    fcmOptions: get(m, 'fcm_options', 'fcmOptions'),
  };
  if (a) {
    const ttl = a.ttl;
    out.android = {
      pointer: ap,
      priority: a.priority,
      priorityPointer: `${ap}/priority`,
      priorityNorm: normPriority(a.priority),
      ttlRaw: ttl,
      // admin SDK: number in milliseconds; REST: Duration string.
      ttlSeconds:
        typeof ttl === 'number'
          ? style === 'admin'
            ? ttl / 1000
            : ttl
          : durationSeconds(ttl),
      ttlPointer: `${ap}/ttl`,
      collapseKey: get(a, 'collapse_key', 'collapseKey'),
      notification: isObj(a.notification) ? a.notification : undefined,
      channelId: isObj(a.notification)
        ? get(a.notification, 'channel_id', 'channelId')
        : undefined,
    };
  }
  if (isObj(m.android_v2))
    out.androidV2 = { pointer: `${base}/android_v2`, value: m.android_v2 };
  if (isObj(m.apns)) {
    const pp = `${base}/apns`;
    const payload = isObj(m.apns.payload) ? m.apns.payload : undefined;
    out.apns = {
      pointer: pp,
      headers: isObj(m.apns.headers) ? m.apns.headers : undefined,
      headersPointer: `${pp}/headers`,
      headersGiven: isObj(m.apns.headers),
      aps: payload && isObj(payload.aps) ? payload.aps : undefined,
      apsPointer: `${pp}/payload/aps`,
      payload,
    };
  }
  return out;
}

function apns(
  payload: Obj,
  payloadPtr: string,
  headers: Obj | undefined,
  base: string
): NormalizedMessage {
  return {
    format: 'apns',
    base,
    raw: payload,
    style: 'apns',
    apns: {
      pointer: payloadPtr,
      headers: headers as Record<string, string> | undefined,
      headersPointer: `${base}/headers`,
      headersGiven: !!headers,
      aps: isObj(payload.aps) ? payload.aps : undefined,
      apsPointer: `${payloadPtr}/aps`,
      payload,
    },
  };
}

function legacy(o: Obj, base: string): NormalizedMessage {
  return {
    format: 'fcm-legacy',
    base,
    raw: o,
    style: 'legacy',
    target: o.to,
    notification: isObj(o.notification) ? o.notification : undefined,
    data: isObj(o.data) ? o.data : undefined,
    dataPointer: `${base}/data`,
    android: {
      pointer: base,
      priority: o.priority,
      priorityPointer: `${base}/priority`,
      priorityNorm: normPriority(o.priority),
      ttlRaw: o.time_to_live,
      ttlSeconds:
        typeof o.time_to_live === 'number' ? o.time_to_live : undefined,
      ttlPointer: `${base}/time_to_live`,
      collapseKey: o.collapse_key,
    },
  };
}

function expo(o: Obj, base: string): NormalizedMessage {
  const hasVisible = o.title != null || o.body != null;
  return {
    format: 'expo',
    base,
    raw: o,
    style: 'expo',
    target: Array.isArray(o.to) ? o.to.join(',') : o.to,
    notification: hasVisible ? { title: o.title, body: o.body } : undefined,
    data: isObj(o.data) ? o.data : undefined,
    dataPointer: `${base}/data`,
    android: {
      pointer: base,
      priority: o.priority,
      priorityPointer: `${base}/priority`,
      priorityNorm: normPriority(o.priority),
      ttlRaw: o.ttl,
      ttlSeconds: typeof o.ttl === 'number' ? o.ttl : undefined,
      ttlPointer: `${base}/ttl`,
      channelId: o.channelId,
    },
  };
}
