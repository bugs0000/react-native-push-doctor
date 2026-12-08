import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AccessibilityInfo, I18nManager } from 'react-native';
import type { HealthStrings } from './strings';
import { EN } from './strings';
import type { HealthTheme } from './theme';
import { lightTheme } from './theme';
import { getSvg } from './optional';

export interface HealthUIContextValue {
  theme: HealthTheme;
  strings: HealthStrings;
  appName: string;
  /** react-native-svg is available and enabled. */
  svg: boolean;
  reduceMotion: boolean;
  rtl: boolean;
}

const HealthUIContext = createContext<HealthUIContextValue>({
  theme: lightTheme,
  strings: EN,
  appName: 'this app',
  svg: false,
  reduceMotion: false,
  rtl: false,
});

export function useHealthUI(): HealthUIContextValue {
  return useContext(HealthUIContext);
}

/** System "reduce motion", or a forced value. */
export function useReduceMotion(forced?: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (forced !== undefined) {
      return undefined;
    }
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => alive && setOn(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (v: boolean) => setOn(v)
    );
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, [forced]);
  return forced ?? on;
}

export interface HealthUIProviderProps {
  theme?: HealthTheme;
  strings?: HealthStrings;
  appName?: string;
  /** false = never use react-native-svg even when installed. */
  useSvg?: boolean;
  reduceMotion?: boolean;
  /** Force direction; default I18nManager.isRTL. */
  rtl?: boolean;
  children: ReactNode;
}

/**
 * Provides theme/strings to the building blocks. NotificationHealthScreen
 * renders one for you; use it directly only when composing your own screen
 * from <HealthSummary />, <IssueCard /> etc.
 */
export function HealthUIProvider(props: HealthUIProviderProps) {
  const reduceMotion = useReduceMotion(props.reduceMotion);
  const value = useMemo<HealthUIContextValue>(
    () => ({
      theme: props.theme ?? lightTheme,
      strings: props.strings ?? EN,
      appName: props.appName ?? 'this app',
      svg: props.useSvg !== false && getSvg() !== null,
      reduceMotion,
      rtl: props.rtl ?? I18nManager.isRTL,
    }),
    [
      props.theme,
      props.strings,
      props.appName,
      props.useSvg,
      reduceMotion,
      props.rtl,
    ]
  );
  return (
    <HealthUIContext.Provider value={value}>
      {props.children}
    </HealthUIContext.Provider>
  );
}
