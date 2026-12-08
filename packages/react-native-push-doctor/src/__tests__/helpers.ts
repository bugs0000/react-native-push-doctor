import { Platform } from 'react-native';

export function setPlatform(os: 'ios' | 'android'): void {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
  Object.defineProperty(Platform, 'select', {
    configurable: true,
    value: (o: Record<string, unknown>) => o[os] ?? o.default,
  });
}
