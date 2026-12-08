/**
 * ROM detection spec (FROZEN CONTRACT).
 *
 * Detection is a pure function of (Build fields, system properties) so it is
 * identical in the app runtime, the CLI and tests. The native side only reads
 * the property keys listed in ROM_PROPERTY_KEYS (via `getprop`) and returns
 * them; this file decides.
 *
 * ORDER MATTERS. Rules are evaluated top to bottom and the first match wins:
 *   - HyperOS before MIUI (HyperOS devices still carry the MIUI props)
 *   - realmeUI before ColorOS (realmeUI also carries the oplus/oppo props)
 *   - HarmonyOS NEXT (Android-compatible) before HarmonyOS
 *   - EMUI is only accepted when ro.build.version.emui contains "emotionui"
 *     (MagicUI 6.1 reports "MagicUI_6.1.0" in the same key)
 *
 * Property keys and the order are facts observed in getActivity/DeviceCompat
 * (Apache-2.0, https://github.com/getActivity/DeviceCompat, DeviceOs.java).
 * This is an independent re-expression as data; see NOTICE.
 */
import type { RomId } from './types';

export interface BuildInfo {
  /** android.os.Build.BRAND */
  brand: string;
  /** android.os.Build.MANUFACTURER */
  manufacturer: string;
  /** android.os.Build.MODEL */
  model?: string;
  /** android.os.Build.DISPLAY (often the ROM build string) */
  display?: string;
  /** android.os.Build.VERSION.SDK_INT */
  sdkInt?: number;
}

export type SystemProperties = Record<string, string | undefined | null>;

export interface RomDetectionRule {
  rom: RomId;
  /** Human name ("HyperOS"). */
  name: string;
  /**
   * The rule matches when ANY of these keys is non-empty, and (when
   * `contains` is set) the first non-empty value contains `contains`
   * (case-insensitive).
   */
  anyOf: string[];
  contains?: string;
  /** Keys read for the version, in order. First non-empty wins. */
  versionKeys: string[];
  /** Keys read for region (MIUI/HyperOS). */
  regionKeys?: string[];
}

const MI_REGION = [
  'ro.miui.build.region',
  'ro.miui.region',
  'ro.vendor.miui.region',
];

/** Ordered. First match wins. Part of the frozen contract. */
export const ROM_DETECTION_RULES: readonly RomDetectionRule[] = [
  {
    rom: 'hyperos',
    name: 'HyperOS',
    anyOf: ['ro.mi.os.version.name', 'ro.mi.os.version.code'],
    versionKeys: ['ro.mi.os.version.name', 'ro.mi.os.version.incremental'],
    regionKeys: MI_REGION,
  },
  {
    rom: 'miui',
    name: 'MIUI',
    anyOf: ['ro.miui.ui.version.name', 'ro.miui.ui.version.code'],
    versionKeys: ['ro.miui.ui.version.name', 'ro.build.version.incremental'],
    regionKeys: MI_REGION,
  },
  {
    rom: 'realmeui',
    name: 'realme UI',
    anyOf: ['ro.build.version.realmeui'],
    versionKeys: ['ro.build.version.realmeui'],
  },
  {
    rom: 'coloros',
    name: 'ColorOS',
    anyOf: ['ro.build.version.oplusrom', 'ro.build.version.opporom'],
    versionKeys: [
      'ro.build.version.oplusrom',
      'ro.build.version.opporom',
      'ro.build.version.oplusrom.confidential',
      'ro.build.display.id.show',
      'persist.sys.oplus.ota_ver_display',
      'ro.build.display.id',
    ],
  },
  {
    rom: 'originos',
    name: 'OriginOS',
    anyOf: ['ro.vivo.os.build.display.id'],
    contains: 'origin',
    versionKeys: [
      'ro.vivo.os.build.display.id',
      'ro.vivo.product.version',
      'ro.vivo.os.version',
    ],
  },
  {
    rom: 'funtouchos',
    name: 'Funtouch OS',
    anyOf: ['ro.vivo.os.build.display.id'],
    contains: 'funtouch',
    versionKeys: ['ro.vivo.os.build.display.id', 'ro.vivo.os.version'],
  },
  {
    rom: 'magicos',
    name: 'MagicOS',
    anyOf: ['msc.config.magic.version', 'ro.build.version.magic'],
    versionKeys: [
      'msc.config.magic.version',
      'ro.build.version.magic',
      'ro.honor.build.display.id',
    ],
  },
  {
    rom: 'harmonyos-next',
    name: 'HarmonyOS NEXT (Android-compatible)',
    anyOf: [
      'ro.product.anco.devicetype',
      'ro.product.os.dist.anco.apiversion',
      'ro.product.os.dist.anco.releasetype',
    ],
    versionKeys: ['ro.sys.anco.product.software.version'],
  },
  {
    rom: 'harmonyos',
    name: 'HarmonyOS',
    anyOf: ['ro.build.ohos.devicetype', 'persist.sys.ohos.osd.cloud.switch'],
    versionKeys: [
      'hw_sc.build.platform.version',
      'ro.huawei.build.display.id',
      'ro.comp.hl.product_base_version',
    ],
  },
  {
    rom: 'magicos',
    name: 'MagicUI',
    anyOf: ['ro.build.version.emui'],
    contains: 'magicui',
    versionKeys: ['ro.build.version.emui'],
  },
  {
    rom: 'emui',
    name: 'EMUI',
    anyOf: ['ro.build.version.emui'],
    contains: 'emotionui',
    versionKeys: ['ro.build.version.emui'],
  },
  {
    rom: 'oneui',
    name: 'One UI',
    anyOf: ['ro.build.version.oneui'],
    versionKeys: ['ro.build.version.oneui'],
  },
  {
    rom: 'oxygenos',
    name: 'OxygenOS',
    anyOf: ['ro.oxygen.version'],
    versionKeys: ['ro.oxygen.version'],
  },
  {
    rom: 'h2os',
    name: 'H2OS',
    anyOf: ['ro.rom.version'],
    contains: 'h2os',
    versionKeys: ['ro.rom.version'],
  },
  {
    rom: 'flyme',
    name: 'Flyme',
    anyOf: ['ro.flyme.published', 'ro.flyme.version.id'],
    versionKeys: ['ro.flyme.version.id', 'ro.build.display.id'],
  },
  {
    rom: 'nebulaaios',
    name: 'Nebula AIOS',
    anyOf: ['ro.build.MiFavor_version'],
    contains: 'nebulaaios',
    versionKeys: ['ro.build.display.id'],
  },
  {
    rom: 'redmagicos',
    name: 'RedMagic OS',
    anyOf: ['ro.build.MiFavor_version'],
    contains: 'redmagicos',
    versionKeys: ['ro.build.display.id'],
  },
  {
    rom: 'myos',
    name: 'MyOS',
    anyOf: ['ro.build.MiFavor_version'],
    contains: 'myos',
    versionKeys: ['ro.build.display.id'],
  },
  {
    rom: 'mifavor',
    name: 'MiFavor UI',
    anyOf: ['ro.build.MiFavor_version'],
    contains: 'zte',
    versionKeys: ['ro.build.MiFavor_version'],
  },
  {
    rom: 'nubiaui',
    name: 'nubia UI',
    anyOf: ['ro.build.nubia.rom.name'],
    contains: 'nubiaui',
    versionKeys: ['ro.build.nubia.rom.code'],
  },
  {
    rom: 'zuxos',
    name: 'ZUX OS',
    anyOf: ['ro.config.lgsi.os.name'],
    contains: 'zuxos',
    versionKeys: ['ro.config.lgsi.os.version', 'ro.config.lgsi.fp.incremental'],
  },
  {
    rom: 'zui',
    name: 'ZUI',
    anyOf: ['ro.com.zui.version', 'ro.zui.version.status'],
    versionKeys: ['ro.com.zui.version'],
  },
  {
    rom: 'obricui',
    name: 'Obric UI',
    anyOf: ['init.svc.bytecellular'],
    versionKeys: ['ro.os.ota.version', 'ro.system_ext.ota.version'],
  },
  {
    rom: 'rogui',
    name: 'ROG UI',
    anyOf: ['ro.asus.rog'],
    versionKeys: ['ro.build.version.incremental'],
  },
  {
    rom: 'smartisanos',
    name: 'Smartisan OS',
    anyOf: ['ro.smartisan.version', 'ro.smartisan.sa'],
    versionKeys: ['ro.smartisan.version'],
  },
  {
    rom: 'eui',
    name: 'EUI',
    anyOf: ['ro.letv.release.version', 'ro.product.letv_model'],
    versionKeys: ['ro.letv.release.version'],
  },
  {
    rom: '360ui',
    name: '360 UI',
    anyOf: ['ro.build.uiversion'],
    contains: '360ui',
    versionKeys: ['ro.build.uiversion'],
  },
];

/**
 * Brand fallbacks used only when no property rule matched. These are
 * heuristics (confidence "heuristic"): Transsion ROMs have no documented
 * marker property in the studied sources.
 */
export const ROM_BRAND_FALLBACKS: Readonly<Record<string, RomId>> = {
  samsung: 'oneui',
  tecno: 'hios',
  infinix: 'xos',
  itel: 'itelos',
  google: 'stock',
  nokia: 'stock',
  motorola: 'stock',
  sony: 'stock',
  fairphone: 'stock',
  nothing: 'stock',
};

/** Every key the native side must read (deduplicated, stable order). */
export const ROM_PROPERTY_KEYS: readonly string[] = Array.from(
  new Set([
    ...ROM_DETECTION_RULES.flatMap((r) => [
      ...r.anyOf,
      ...r.versionKeys,
      ...(r.regionKeys ?? []),
    ]),
    // Extra facts used by diagnose()
    'persist.sys.miui_optimization',
    'ro.miui.cts',
    'ro.build.display.id',
    'ro.build.version.incremental',
  ])
);

export interface RomInfo {
  rom: RomId;
  romName: string;
  /** Normalised dotted numeric version ("14.0.2"), or "" when unknown. */
  romVersion: string;
  /** Raw value the version came from. */
  romVersionRaw: string;
  /** MIUI/HyperOS: "cn" | "global" | other region code. */
  region?: string;
  /** "property" = matched a rule; "brand" = brand fallback; "none" = no signal. */
  matchedBy: 'property' | 'brand' | 'none';
  /** Property key that matched (when matchedBy = "property"). */
  matchedKey?: string;
}

/** Locale-independent lower case (avoids the Turkish-I bug, AutoStarter #66). */
export function lowerRoot(value: string | undefined | null): string {
  if (!value) {
    return '';
  }
  // ASCII-only lowering: brand/manufacturer strings are ASCII in practice and
  // this must never produce "huaweı".
  return value
    .replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32))
    .trim();
}

function prop(props: SystemProperties, key: string): string {
  const v = props[key];
  return typeof v === 'string' ? v.trim() : '';
}

/**
 * Extract a dotted numeric version from raw ROM strings:
 *   "OS2.0.105.0.VNCMIXM" -> "2.0.105.0", "V14" -> "14", "V816" -> "816",
 *   "EmotionUI_13.0.0" -> "13.0.0", "50101" (One UI) -> "5.1.1",
 *   "PD2183_A_13.1.10.3.W30" (vivo) -> "13.1.10.3"
 */
export function normaliseRomVersion(rom: RomId, raw: string): string {
  if (!raw) {
    return '';
  }
  if (rom === 'oneui' && /^\d{5}$/.test(raw)) {
    // 50101 -> 5.1.1 (major*10000 + minor*100 + patch)
    const n = Number(raw);
    return `${Math.floor(n / 10000)}.${Math.floor((n % 10000) / 100)}.${n % 100}`;
  }
  // MIUI ro.miui.ui.version.name: V10, V11, V12, V125 (12.5), V130, V140, V816 (8.16).
  const miui = rom === 'miui' ? raw.trim().match(/^V(\d+)$/i) : null;
  if (miui) {
    const d = miui[1]!;
    if (d.length <= 2) {
      return d;
    }
    const two = Number(d.slice(0, 2));
    return two >= 10 && two <= 19
      ? `${d.slice(0, 2)}.${d.slice(2)}`
      : `${d.slice(0, 1)}.${d.slice(1)}`;
  }
  const dotted = raw.match(/\d+(?:\.\d+)+/);
  if (dotted) {
    return dotted[0];
  }
  const single = raw.match(/\d+/);
  return single ? single[0] : '';
}

/**
 * Display name only (never the rom id, never the order). OnePlus OxygenOS 12+ is built
 * on the ColorOS base and carries ro.build.version.oplusrom, so it matches the ColorOS
 * rule (DeviceCompat DeviceOs.java does the same); the props we read do not separate
 * OxygenOS (global) from ColorOS (China) OnePlus units, so both names are shown.
 * Versions line up (OxygenOS 14 = ColorOS 14). Study note A, OnePlus rows.
 */
function displayName(
  rule: { rom: RomId; name: string },
  build: BuildInfo
): string {
  if (
    rule.rom === 'coloros' &&
    (lowerRoot(build.brand) === 'oneplus' ||
      lowerRoot(build.manufacturer) === 'oneplus')
  ) {
    return 'OxygenOS / ColorOS';
  }
  return rule.name;
}

/** Pure ROM detection. Same result in app, CLI and tests. */
export function detectRom(build: BuildInfo, props: SystemProperties): RomInfo {
  for (const rule of ROM_DETECTION_RULES) {
    const hitKey = rule.anyOf.find((k) => prop(props, k) !== '');
    if (!hitKey) {
      continue;
    }
    if (rule.contains) {
      const value = lowerRoot(prop(props, hitKey));
      if (!value.includes(rule.contains)) {
        continue;
      }
    }
    const versionKey = rule.versionKeys.find((k) => prop(props, k) !== '');
    const raw = versionKey ? prop(props, versionKey) : '';
    const regionKey = rule.regionKeys?.find((k) => prop(props, k) !== '');
    const info: RomInfo = {
      rom: rule.rom,
      romName: displayName(rule, build),
      romVersion: normaliseRomVersion(rule.rom, raw),
      romVersionRaw: raw,
      matchedBy: 'property',
      matchedKey: hitKey,
    };
    if (regionKey) {
      info.region = lowerRoot(prop(props, regionKey));
    }
    return info;
  }
  const brand = lowerRoot(build.brand);
  const manufacturer = lowerRoot(build.manufacturer);
  const fallback =
    ROM_BRAND_FALLBACKS[brand] ?? ROM_BRAND_FALLBACKS[manufacturer];
  if (fallback) {
    return {
      rom: fallback,
      romName: fallback,
      romVersion: '',
      romVersionRaw: '',
      matchedBy: 'brand',
    };
  }
  return {
    rom: 'unknown',
    romName: 'unknown',
    romVersion: '',
    romVersionRaw: '',
    matchedBy: 'none',
  };
}

/**
 * Compare dotted numeric versions. Returns -1, 0, 1. Missing segments are 0.
 * Non-numeric input compares as "0".
 */
export function compareVersions(
  a: string,
  b: string,
  /** Compare only as many components as `b` has ("15.0.2" vs "15" = 0). */
  truncateToB = false
): number {
  const pa = (a.match(/\d+(?:\.\d+)*/)?.[0] ?? '0').split('.').map(Number);
  const pb = (b.match(/\d+(?:\.\d+)*/)?.[0] ?? '0').split('.').map(Number);
  const len = truncateToB ? pb.length : Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}
