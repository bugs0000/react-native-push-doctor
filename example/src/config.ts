/**
 * Shared example settings: profiles (built-in + one custom), the channels the
 * example app creates natively (MainApplication.kt), and the probes.
 */
import {
  PROFILES,
  type ChannelExpectation,
  type CustomProfile,
  type Profile,
} from 'react-native-push-doctor';

/** A custom profile: chat, but battery and OEM items one level more urgent. */
export const CUSTOM_PROFILE: CustomProfile = {
  base: 'chat',
  name: 'chat-strict-battery',
  weights: { 'android.battery.*': 1, 'oem.*': 1 },
};

export type ProfileChoice = Profile | 'custom';
export const PROFILE_CHOICES: readonly ProfileChoice[] = [
  ...PROFILES,
  'custom',
];

export function resolveProfile(choice: string): Profile | CustomProfile {
  if (choice === 'custom') {
    return CUSTOM_PROFILE;
  }
  return (
    (PROFILES as readonly string[]).includes(choice) ? choice : 'chat'
  ) as Profile;
}

/**
 * Channels created by MainApplication.kt on Android 8+:
 *   messages  IMPORTANCE_HIGH     (role alerts: must be able to heads-up)
 *   updates   IMPORTANCE_DEFAULT  (role default)
 *   quiet     IMPORTANCE_LOW      (role silent)
 */
export const DEFAULT_CHANNELS: ChannelExpectation[] = [
  { id: 'messages', role: 'alerts' },
  { id: 'updates', role: 'default' },
  { id: 'quiet', role: 'silent' },
];

/** "messages:alerts,updates" -> expectations. Undefined -> defaults. */
export function parseChannels(v?: string): ChannelExpectation[] {
  if (v === undefined) {
    return DEFAULT_CHANNELS;
  }
  return v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [id, role] = s.split(':');
      return role === 'alerts' || role === 'default' || role === 'silent'
        ? { id: id!, role }
        : { id: id! };
    });
}
