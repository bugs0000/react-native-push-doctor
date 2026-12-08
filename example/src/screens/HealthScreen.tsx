/**
 * 1. The drop-in screen (what the README shows). Add-on probes come from the
 * global registry (App.tsx calls registerMiuiProbe(registerProbe)).
 */
import type { CustomProfile, Profile } from 'react-native-push-doctor';
import { NotificationHealthScreen } from 'react-native-push-doctor/ui';
import { DEFAULT_CHANNELS } from '../config';

export function HealthScreen({
  profile,
  onBack,
}: {
  profile: Profile | CustomProfile;
  onBack?: () => void;
}) {
  return (
    <NotificationHealthScreen
      appName="Push Doctor Example"
      profile={profile}
      channels={DEFAULT_CHANNELS}
      onBack={onBack}
      // Developer view is on in __DEV__ by default; force it for the demo app.
      devMode
    />
  );
}
