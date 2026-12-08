/**
 * Optional peer dependencies, detected at runtime.
 *
 * Metro treats `require()` inside try/catch as an OPTIONAL dependency
 * (transformer option `allowOptionalDependencies`, on by default in the
 * React Native and Expo Metro configs), so apps without these packages still
 * bundle. Types are local on purpose: no type import from an optional package.
 */
import type { ComponentType, ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

type AnyProps = Record<string, unknown> & { children?: ReactNode };

export interface SvgLike {
  Svg: ComponentType<AnyProps>;
  Path: ComponentType<AnyProps>;
  Circle: ComponentType<AnyProps>;
  Rect: ComponentType<AnyProps>;
}

export interface SafeAreaViewLike {
  SafeAreaView: ComponentType<{
    edges?: readonly ('top' | 'right' | 'bottom' | 'left')[];
    style?: StyleProp<ViewStyle>;
    children?: ReactNode;
  }>;
}

let svgCache: SvgLike | null | undefined;
let safeCache: SafeAreaViewLike | null | undefined;

export function getSvg(): SvgLike | null {
  if (svgCache !== undefined) {
    return svgCache;
  }
  try {
    const m = require('react-native-svg') as
      Record<string, unknown> | undefined;
    const Svg = (m?.Svg ?? m?.default) as SvgLike['Svg'] | undefined;
    if (m && Svg && m.Path && m.Circle && m.Rect) {
      svgCache = {
        Svg,
        Path: m.Path as SvgLike['Path'],
        Circle: m.Circle as SvgLike['Circle'],
        Rect: m.Rect as SvgLike['Rect'],
      };
    } else {
      svgCache = null;
    }
  } catch {
    svgCache = null;
  }
  return svgCache;
}

export function getSafeArea(): SafeAreaViewLike | null {
  if (safeCache !== undefined) {
    return safeCache;
  }
  try {
    const m = require('react-native-safe-area-context') as
      Record<string, unknown> | undefined;
    safeCache = m?.SafeAreaView
      ? { SafeAreaView: m.SafeAreaView as SafeAreaViewLike['SafeAreaView'] }
      : null;
  } catch {
    safeCache = null;
  }
  return safeCache;
}

/** Tests only: force a module present (object) or missing (null); undefined resets. */
export function __setOptionalModules(o: {
  svg?: SvgLike | null | undefined;
  safeArea?: SafeAreaViewLike | null | undefined;
}): void {
  if ('svg' in o) {
    svgCache = o.svg;
  }
  if ('safeArea' in o) {
    safeCache = o.safeArea;
  }
}
