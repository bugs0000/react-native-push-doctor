/**
 * Null-safe access to the TurboModule. Missing module (Expo Go, web, unit
 * tests without a mock) never throws from diagnose(): items become
 * "unknown" with fix.unavailableReason "native-unavailable".
 */
import NativePushDoctor, { type Spec } from './specs/NativePushDoctor';
import { PushDoctorError } from './errors';

export { PushDoctorError };

let override: Spec | null | undefined;

/** Test hook: inject a fake native module (null = simulate missing). */
export function __setNativeModuleForTests(m: Spec | null | undefined): void {
  override = m;
}

export function getNative(): Spec | null {
  if (override !== undefined) {
    return override;
  }
  return NativePushDoctor ?? null;
}

export function requireNative(): Spec {
  const m = getNative();
  if (!m) {
    throw new PushDoctorError(
      'E_NATIVE_UNAVAILABLE',
      'react-native-push-doctor native module is not linked. Rebuild the app (New Architecture, RN >= 0.76); Expo Go is not supported: use a development build.'
    );
  }
  return m;
}

/** Promise with a timeout; resolves `fallback` on timeout. */
export function withTimeout<T>(
  p: Promise<T>,
  ms: number,
  fallback: T
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}
