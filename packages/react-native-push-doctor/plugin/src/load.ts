/**
 * Prefer the app's own `expo/config-plugins` (same version as its prebuild),
 * fall back to `@expo/config-plugins`.
 */
export function loadConfigPlugins(): typeof import('@expo/config-plugins') {
  try {
    return require('expo/config-plugins');
  } catch {
    return require('@expo/config-plugins');
  }
}
