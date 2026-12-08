/**
 * FCM priority-downgrade adapters. Each received message is recorded into a
 * native ring buffer (last 50) as {priority, originalPriority}; diagnose()
 * reports `fcm.priority.downgraded` with the ratio.
 *
 * Ints follow RemoteMessage.PRIORITY_*: 0 unknown, 1 high, 2 normal
 * (https://firebase.google.com/docs/reference/android/com/google/firebase/messaging/RemoteMessage).
 */
import { Platform } from 'react-native';
import { getNative } from '../native';

export interface PriorityMessage {
  messageId?: string | null;
  priority?: number | null;
  originalPriority?: number | null;
  sentTime?: number | null;
}

function record(m: PriorityMessage | null | undefined, hook: string): boolean {
  if (Platform.OS !== 'android' || !m) {
    return false;
  }
  if (
    typeof m.priority !== 'number' ||
    typeof m.originalPriority !== 'number'
  ) {
    return false;
  }
  const n = getNative();
  if (!n) {
    return false;
  }
  n.recordRemoteMessage({
    messageId: m.messageId ?? null,
    priority: m.priority,
    originalPriority: m.originalPriority,
    sentTime: m.sentTime ?? 0,
    hook,
  });
  return true;
}

/**
 * @react-native-firebase/messaging: call from onMessage and
 * setBackgroundMessageHandler. RNFB's RemoteMessage carries both fields.
 *
 *   messaging().onMessage(recordRemoteMessage);
 *   messaging().setBackgroundMessageHandler(async (m) => { recordRemoteMessage(m); });
 */
export function recordRemoteMessage(
  message: PriorityMessage | null | undefined
): boolean {
  return record(message, 'rnfb');
}

interface ExpoLikeNotification {
  request?: { identifier?: string; trigger?: unknown };
}

/**
 * expo-notifications: on Android, `notification.request.trigger.remoteMessage`
 * is the serialised Firebase RemoteMessage including `priority` and
 * `originalPriority` (expo RemoteMessageSerializer).
 *
 *   Notifications.addNotificationReceivedListener(recordExpoNotification);
 */
export function recordExpoNotification(
  notification: ExpoLikeNotification | null | undefined
): boolean {
  const trigger = notification?.request?.trigger as
    { remoteMessage?: PriorityMessage } | undefined;
  return record(trigger?.remoteMessage, 'expo');
}

/** Clear the native ring buffer. */
export async function clearPriorityHistory(): Promise<void> {
  const n = getNative();
  if (n && Platform.OS === 'android') {
    await n.clearPriorityHistory();
  }
}
