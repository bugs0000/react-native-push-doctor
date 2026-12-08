/**
 * Builds the ProjectModel every rule reads: package.json deps, Expo config,
 * app + merged + library AndroidManifests (with "which library added this"),
 * SDK levels, iOS plist/entitlements, Firebase config files.
 */
import * as path from 'path';
import type { Attribution, Confidence, Location } from '../types';
import {
  loadExpo,
  normalizePermission,
  type ExpoInfo,
  type ExpoMode,
} from './expo';
import {
  exists,
  findFiles,
  isDir,
  listDir,
  mtime,
  readJson,
  readText,
  rel,
  resolvePackageDir,
} from './fsutil';
import { readGradleSdks, type SdkValue } from './gradle';
import { loadIos, type IosInfo } from './ios';
import {
  libraryFromBlame,
  parseManifest,
  parseMergerReport,
  type BlameMap,
  type ComponentDecl,
  type ManifestDoc,
} from './manifest';

export interface LibraryManifest {
  pkg: string;
  version?: string;
  doc: ManifestDoc;
}

export interface EffectivePermission {
  name: string;
  maxSdk?: number;
  attribution: Attribution[];
  location?: Location;
  /** Added by a react-native-push-doctor config plugin flag (Expo config). */
  pluginFlag?: { flag: string; value: string; file: string; line?: number };
}

export interface EffectiveComponent extends ComponentDecl {
  attribution: Attribution[];
  location?: Location;
}

export interface EffectiveManifest {
  source: 'merged' | 'simulated' | 'none';
  mergedFile?: string;
  mergerReportFile?: string;
  permissions: Map<string, EffectivePermission>;
  components: EffectiveComponent[];
  metaData: Map<
    string,
    {
      value?: string;
      resource?: string;
      location?: Location;
      attribution: Attribution[];
    }
  >;
  /** Permissions removed by the app (tools:node="remove" or Expo android.blockedPermissions). */
  removedPermissions: Map<string, Location | undefined>;
}

export interface ProjectModel {
  root: string;
  kind: 'bare' | 'expo-prebuild' | 'expo-managed' | 'unknown';
  pkg?: {
    name?: string;
    deps: Record<string, string>;
    devDeps: Record<string, string>;
  };
  expo?: ExpoInfo;
  android: {
    present: boolean;
    appManifest?: ManifestDoc;
    merged?: ManifestDoc;
    /** The app manifest changed after the merged manifest was built. */
    mergedStale: boolean;
    effective: EffectiveManifest;
    targetSdk?: SdkValue;
    compileSdk?: SdkValue;
    minSdk?: SdkValue;
    googleServicesJson?: string;
    libraryManifests: LibraryManifest[];
  };
  ios: IosInfo;
  problems: { file: string; message: string }[];
  /** Installed version of a dependency (node_modules), else the declared range. */
  depVersion(name: string): string | undefined;
  hasDep(name: string): boolean;
  /** Dependencies listed in package.json that are not installed (library manifests unread). */
  missingDeps: string[];
}

export interface LoadOptions {
  expoMode?: ExpoMode;
  allowExec?: boolean;
  expoConfigFile?: string;
  variant?: string;
  manifestPath?: string;
  mergedManifestPath?: string;
  mergerReportPath?: string;
  /** Use the merged manifest when present (default true). */
  useMerged?: boolean;
  sdkDefaults?: {
    expo?: Record<string, { targetSdk: number; compileSdk?: number }>;
    reactNative?: Record<string, { targetSdk: number; compileSdk?: number }>;
  };
}

/**
 * Template/SDK defaults only ever go up, so for a version missing from the
 * policy table the closest LOWER known entry is a safe lower bound.
 * Keys: Expo majors ("55") or RN minors ("0.85"), compared numerically.
 */
function defaultFor<T>(
  table: Record<string, T> | undefined,
  version: number
): { key: string; value: T; exact: boolean } | undefined {
  if (!table) return undefined;
  const num = (k: string) =>
    k.includes('.')
      ? Number(k.split('.')[0]) + Number(k.split('.')[1]) / 1000
      : Number(k);
  let best: string | undefined;
  for (const k of Object.keys(table))
    if (num(k) <= version + 1e-9 && (best === undefined || num(k) > num(best)))
      best = k;
  return best === undefined
    ? undefined
    : {
        key: best,
        value: table[best]!,
        exact: Math.abs(num(best) - version) < 1e-9,
      };
}

export function loadProject(
  rootIn: string,
  opts: LoadOptions = {}
): ProjectModel {
  const root = path.resolve(rootIn);
  const R = (f: string) => rel(root, f);
  const problems: { file: string; message: string }[] = [];

  const pkgJson = readJson<Record<string, any>>(
    path.join(root, 'package.json')
  );
  const deps: Record<string, string> = { ...(pkgJson?.dependencies ?? {}) };
  const devDeps: Record<string, string> = {
    ...(pkgJson?.devDependencies ?? {}),
  };
  const installedVersion = new Map<string, string | undefined>();
  const depVersion = (name: string) => {
    if (!installedVersion.has(name)) {
      const dir = resolvePackageDir(root, name);
      installedVersion.set(
        name,
        dir
          ? readJson<{ version?: string }>(path.join(dir, 'package.json'))
              ?.version
          : undefined
      );
    }
    return installedVersion.get(name) ?? deps[name] ?? devDeps[name];
  };
  const hasDep = (name: string) => name in deps || name in devDeps;

  const expo = loadExpo(root, {
    mode: opts.expoMode ?? 'auto',
    allowExec: opts.allowExec ?? true,
    providedConfigFile: opts.expoConfigFile,
  });
  const androidDir = path.join(root, 'android');
  const androidPresent = isDir(androidDir);
  const iosPresent = isDir(path.join(root, 'ios'));
  const kind: ProjectModel['kind'] = expo
    ? androidPresent || iosPresent
      ? 'expo-prebuild'
      : 'expo-managed'
    : androidPresent || iosPresent
      ? 'bare'
      : 'unknown';

  // --- Android manifests ---------------------------------------------------
  const parse = (file: string): ManifestDoc | undefined => {
    const raw = readText(file);
    if (raw == null) return undefined;
    try {
      return parseManifest(raw, R(file));
    } catch (e) {
      problems.push({ file: R(file), message: (e as Error).message });
      return undefined;
    }
  };
  const appManifestPath = opts.manifestPath
    ? path.resolve(root, opts.manifestPath)
    : path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
  const appManifest = parse(appManifestPath);

  let merged: ManifestDoc | undefined;
  let mergerReport: { file: string; map: BlameMap } | undefined;
  if (opts.useMerged !== false) {
    const mergedPath = opts.mergedManifestPath
      ? path.resolve(root, opts.mergedManifestPath)
      : findMergedManifest(androidDir, opts.variant);
    if (mergedPath) merged = parse(mergedPath);
    const reportPath = opts.mergerReportPath
      ? path.resolve(root, opts.mergerReportPath)
      : findMergerReport(
          androidDir,
          opts.variant ?? (mergedPath ? variantOf(mergedPath) : undefined)
        );
    const reportText = reportPath ? readText(reportPath) : undefined;
    if (reportPath && reportText)
      mergerReport = {
        file: R(reportPath),
        map: parseMergerReport(reportText),
      };
  }

  const libraryManifests = scanLibraryManifests(root, deps, problems);

  // Expo: manifest produced by config plugins (introspect) for CNG projects.
  let expoManifest: ManifestDoc | undefined;
  if (expo?.introspectedManifestXml && !appManifest) {
    try {
      expoManifest = parseManifest(
        expo.introspectedManifestXml,
        expo.file ?? 'app.json'
      );
    } catch (e) {
      problems.push({
        file: expo.file ?? 'app.json',
        message: `introspected manifest: ${(e as Error).message}`,
      });
    }
  }

  const mergedStale = !!(
    merged &&
    appManifest &&
    mtime(appManifestPath) > mtime(path.resolve(root, merged.file))
  );
  const effective = buildEffective({
    root,
    appManifest,
    merged,
    mergerReport,
    libraryManifests,
    expo,
    expoManifest,
  });
  applyOwnPluginFlags(effective, root, expo, !!appManifest || !!expoManifest);

  // --- SDK levels ----------------------------------------------------------
  const gradle = androidPresent ? readGradleSdks(androidDir, R) : {};
  let targetSdk: SdkValue | undefined;
  let compileSdk: SdkValue | undefined = gradle.compileSdk;
  let minSdk: SdkValue | undefined = gradle.minSdk;
  if (merged?.usesSdk?.targetSdk) {
    targetSdk = {
      value: merged.usesSdk.targetSdk,
      source: merged.file,
      confidence: 'high',
    };
    if (merged.usesSdk.minSdk)
      minSdk = {
        value: merged.usesSdk.minSdk,
        source: merged.file,
        confidence: 'high',
      };
  } else if (gradle.targetSdk) {
    targetSdk = gradle.targetSdk;
  }
  if (expo && (!targetSdk || !compileSdk)) {
    const bp = expo.pluginProps['expo-build-properties'] as
      | { android?: { targetSdkVersion?: number; compileSdkVersion?: number } }
      | undefined;
    if (!targetSdk && bp?.android?.targetSdkVersion) {
      targetSdk = {
        value: bp.android.targetSdkVersion,
        source: `${expo.file} (expo-build-properties)`,
        confidence: 'high',
      };
    }
    if (!compileSdk && bp?.android?.compileSdkVersion) {
      compileSdk = {
        value: bp.android.compileSdkVersion,
        source: `${expo.file} (expo-build-properties)`,
        confidence: 'high',
      };
    }
    const sdkMajor = majorOf(expo.config.sdkVersion ?? depVersion('expo'));
    const hit =
      sdkMajor != null
        ? defaultFor(opts.sdkDefaults?.expo, sdkMajor)
        : undefined;
    if (hit) {
      const src = hit.exact
        ? `Expo SDK ${sdkMajor} default`
        : `Expo SDK ${sdkMajor}: at least the SDK ${hit.key} default`;
      const confidence = hit.exact ? 'medium' : 'low';
      if (!targetSdk)
        targetSdk = {
          value: hit.value.targetSdk,
          source: src,
          confidence,
          ...(hit.exact ? {} : { lowerBound: true }),
        };
      if (!compileSdk && hit.value.compileSdk)
        compileSdk = { value: hit.value.compileSdk, source: src, confidence };
    }
  }
  if (!targetSdk && (androidPresent || expo)) {
    const rn = minorOf(depVersion('react-native'));
    const hit = rn
      ? defaultFor(
          opts.sdkDefaults?.reactNative,
          Number(rn.split('.')[1]) / 1000 + Number(rn.split('.')[0])
        )
      : undefined;
    if (hit)
      targetSdk = {
        value: hit.value.targetSdk,
        source: hit.exact
          ? `React Native ${rn} template default`
          : `React Native ${rn}: at least the ${hit.key} template default`,
        confidence: 'low',
        ...(hit.exact ? {} : { lowerBound: true }),
      };
  }

  // --- Firebase config files -----------------------------------------------
  let googleServicesJson: string | undefined;
  for (const cand of [path.join(androidDir, 'app', 'google-services.json')]) {
    if (exists(cand)) googleServicesJson = R(cand);
  }
  if (!googleServicesJson && expo?.config.android?.googleServicesFile) {
    const f = path.resolve(
      root,
      String(expo.config.android.googleServicesFile)
    );
    if (exists(f)) googleServicesJson = R(f);
  }

  const ios = loadIos(root);
  problems.push(...ios.parseErrors);
  if (!ios.googleServiceInfoPlist && expo?.config.ios?.googleServicesFile) {
    const f = path.resolve(root, String(expo.config.ios.googleServicesFile));
    if (exists(f)) ios.googleServiceInfoPlist = R(f);
  }

  return {
    root,
    kind,
    pkg: pkgJson ? { name: pkgJson.name, deps, devDeps } : undefined,
    expo,
    android: {
      present: androidPresent || kind === 'expo-managed',
      appManifest,
      merged,
      mergedStale,
      effective,
      targetSdk,
      compileSdk,
      minSdk,
      googleServicesJson,
      libraryManifests,
    },
    ios,
    problems,
    depVersion,
    hasDep,
    missingDeps: Object.keys(deps).filter((d) => !resolvePackageDir(root, d)),
  };
}

function majorOf(v: unknown): number | undefined {
  const m = /(\d+)/.exec(String(v ?? ''));
  return m ? parseInt(m[1]!, 10) : undefined;
}
function minorOf(v: unknown): string | undefined {
  const m = /(\d+)\.(\d+)/.exec(String(v ?? ''));
  return m ? `${m[1]}.${m[2]}` : undefined;
}

function variantOf(p: string): string | undefined {
  const m = /merged_manifests?\/([^/]+)\//.exec(p.split(path.sep).join('/'));
  return m?.[1];
}

export function findMergedManifest(
  androidDir: string,
  variant?: string
): string | undefined {
  const inter = path.join(androidDir, 'app', 'build', 'intermediates');
  if (!isDir(inter)) return undefined;
  const cands: string[] = [];
  for (const d of ['merged_manifests', 'merged_manifest']) {
    const base = path.join(inter, d);
    if (isDir(base))
      cands.push(...findFiles(base, (n) => n === 'AndroidManifest.xml', 4));
  }
  if (!cands.length) return undefined;
  const rank = (p: string) => {
    const v = variantOf(p) ?? '';
    if (variant) return v.toLowerCase() === variant.toLowerCase() ? 2 : 0;
    return /release/i.test(v) ? 1 : 0;
  };
  // merged_manifests (after placeholder injection) beats merged_manifest; then variant, then newest.
  cands.sort(
    (a, b) =>
      rank(b) - rank(a) ||
      Number(/merged_manifests/.test(b)) - Number(/merged_manifests/.test(a)) ||
      mtime(b) - mtime(a)
  );
  if (variant && rank(cands[0]!) === 0) return undefined;
  return cands[0];
}

export function findMergerReport(
  androidDir: string,
  variant?: string
): string | undefined {
  const logs = path.join(androidDir, 'app', 'build', 'outputs', 'logs');
  const files = listDir(logs).filter((f) =>
    /^manifest-merger-.*-report\.txt$/.test(f)
  );
  if (!files.length) return undefined;
  if (variant) {
    const exact = files.find(
      (f) =>
        f.toLowerCase() ===
        `manifest-merger-${variant.toLowerCase()}-report.txt`
    );
    if (exact) return path.join(logs, exact);
  }
  files.sort(
    (a, b) =>
      Number(/release/.test(b)) - Number(/release/.test(a)) ||
      mtime(path.join(logs, b)) - mtime(path.join(logs, a))
  );
  return path.join(logs, files[0]!);
}

function scanLibraryManifests(
  root: string,
  deps: Record<string, string>,
  problems: { file: string; message: string }[]
): LibraryManifest[] {
  const dirs = new Map<string, string>();
  for (const name of Object.keys(deps).sort()) {
    const d = resolvePackageDir(root, name);
    if (d) dirs.set(name, d);
  }
  const nm = path.join(root, 'node_modules');
  for (const entry of listDir(nm)) {
    if (entry.startsWith('.')) continue;
    if (entry.startsWith('@')) {
      for (const sub of listDir(path.join(nm, entry))) {
        const name = `${entry}/${sub}`;
        if (!dirs.has(name)) dirs.set(name, path.join(nm, entry, sub));
      }
    } else if (!dirs.has(entry)) {
      dirs.set(entry, path.join(nm, entry));
    }
  }
  const out: LibraryManifest[] = [];
  for (const [name, dir] of [...dirs.entries()].sort((a, b) =>
    a[0] < b[0] ? -1 : 1
  )) {
    for (const mf of ['AndroidManifest.xml', 'AndroidManifestNew.xml']) {
      const file = path.join(dir, 'android', 'src', 'main', mf);
      const raw = readText(file);
      if (raw == null) continue;
      try {
        out.push({
          pkg: name,
          version: readJson<{ version?: string }>(
            path.join(dir, 'package.json')
          )?.version,
          doc: parseManifest(raw, rel(root, file)),
        });
      } catch (e) {
        problems.push({ file: rel(root, file), message: (e as Error).message });
      }
    }
  }
  return out;
}

interface BuildInput {
  root: string;
  appManifest?: ManifestDoc;
  merged?: ManifestDoc;
  mergerReport?: { file: string; map: BlameMap };
  libraryManifests: LibraryManifest[];
  expo?: ExpoInfo;
  expoManifest?: ManifestDoc;
}

function buildEffective(input: BuildInput): EffectiveManifest {
  const {
    appManifest,
    merged,
    mergerReport,
    libraryManifests,
    expo,
    expoManifest,
  } = input;
  const eff: EffectiveManifest = {
    source: merged
      ? 'merged'
      : appManifest || expo || libraryManifests.length
        ? 'simulated'
        : 'none',
    mergedFile: merged?.file,
    mergerReportFile: mergerReport?.file,
    permissions: new Map(),
    components: [],
    metaData: new Map(),
    removedPermissions: new Map(),
  };

  // Where findings should point: the file the developer edits.
  const editable: Location | undefined = appManifest
    ? {
        file: appManifest.file,
        line: appManifest.root.line,
        column: appManifest.root.column,
      }
    : expo?.file
      ? { file: expo.file }
      : undefined;

  // Removals declared by the app.
  for (const p of appManifest?.permissions ?? []) {
    if (p.toolsNode === 'remove')
      eff.removedPermissions.set(p.name, {
        file: appManifest!.file,
        line: p.line,
        column: p.column,
      });
  }
  for (const p of (expo?.config.android?.blockedPermissions as
    string[] | undefined) ?? []) {
    eff.removedPermissions.set(
      normalizePermission(p),
      expo?.file ? { file: expo.file } : undefined
    );
  }

  // Source attribution index: key -> attributions, from every known source manifest.
  const srcIndex = new Map<string, Attribution[]>();
  const addSrc = (key: string, a: Attribution) => {
    let l = srcIndex.get(key);
    if (!l) srcIndex.set(key, (l = []));
    if (!l.some((x) => x.library === a.library && x.file === a.file)) l.push(a);
  };
  const indexDoc = (
    doc: ManifestDoc,
    library: string,
    via: Attribution['via']
  ) => {
    for (const p of doc.permissions) {
      if (p.toolsNode === 'remove') continue;
      addSrc(`uses-permission#${p.name}`, {
        library,
        file: doc.file,
        line: p.line,
        via,
      });
    }
    for (const c of doc.components) {
      if (c.toolsNode === 'remove') continue;
      addSrc(`${c.kind}#${c.name}`, {
        library,
        file: doc.file,
        line: c.line,
        via,
      });
    }
    for (const m of doc.metaData)
      addSrc(`meta-data#${m.name}`, {
        library,
        file: doc.file,
        line: m.line,
        via,
      });
  };
  if (appManifest) indexDoc(appManifest, 'app', 'app-manifest');
  if (expoManifest)
    indexDoc(expoManifest, 'app config (Expo config plugins)', 'expo-plugin');
  if (expo && !appManifest) {
    for (const p of (expo.config.android?.permissions as
      string[] | undefined) ?? []) {
      addSrc(`uses-permission#${normalizePermission(p)}`, {
        library: 'app config (android.permissions)',
        file: expo.file,
        via: 'expo-config',
      });
    }
  }
  for (const lib of libraryManifests)
    indexDoc(lib.doc, lib.pkg, 'library-manifest');

  const attributionFor = (key: string): Attribution[] => {
    const blame = mergerReport?.map.get(key);
    if (blame && blame.length) {
      const out: Attribution[] = [];
      for (const b of blame) {
        if (b.action === 'REJECTED') continue;
        const library = libraryFromBlame(b);
        if (out.some((o) => o.library === library)) continue;
        // Paths outside the project (Gradle caches) are dropped: they leak home dirs and are not actionable.
        const r0 = b.path ? rel(input.root, b.path) : undefined;
        const pathRel =
          r0 && !r0.startsWith('/') && !/^[A-Za-z]:/.test(r0) ? r0 : undefined;
        out.push({
          library,
          file: pathRel,
          line: pathRel ? b.line : undefined,
          via: 'merger-report',
        });
      }
      if (out.length) return out;
    }
    const src = srcIndex.get(key);
    if (src && src.length) return src;
    return [
      {
        library: 'unknown (Gradle/AAR dependency)',
        via: merged ? 'merged-manifest' : 'unknown',
      },
    ];
  };
  const appLocation = (key: string): Location | undefined => {
    const own = srcIndex
      .get(key)
      ?.find(
        (a) =>
          a.via === 'app-manifest' ||
          a.via === 'expo-config' ||
          a.via === 'expo-plugin'
      );
    if (own?.file) return { file: own.file, line: own.line };
    // Added by another app-module source set (src/debug, src/<flavor>, src/<buildType>):
    // the merger report names that manifest, so point there instead of main.
    const fromSourceSet = appSourceSetBlame(key);
    if (fromSourceSet) return fromSourceSet;
    return editable;
  };
  function appSourceSetBlame(key: string): Location | undefined {
    for (const b of mergerReport?.map.get(key) ?? []) {
      if (b.action === 'REJECTED' || !b.path) continue;
      if (libraryFromBlame(b) !== 'app') continue;
      const r = rel(input.root, b.path);
      if (r.startsWith('/') || /^[A-Za-z]:/.test(r) || r.startsWith('..'))
        continue;
      if (!/(^|\/)src\/[^/]+\/AndroidManifest\.xml$/.test(r)) continue;
      return { file: r, line: b.line };
    }
    return undefined;
  }

  if (merged) {
    for (const p of merged.permissions) {
      // A tools:node="remove" added after the last build wins over the (stale) merged manifest.
      if (eff.removedPermissions.has(p.name)) continue;
      const key = `uses-permission#${p.name}`;
      eff.permissions.set(p.name, {
        name: p.name,
        maxSdk: p.maxSdk,
        attribution: attributionFor(key),
        location: appLocation(key),
      });
    }
    for (const c of merged.components) {
      const key = `${c.kind}#${c.name}`;
      eff.components.push({
        ...c,
        attribution: attributionFor(key),
        location: appLocation(key),
      });
    }
    for (const m of merged.metaData) {
      const key = `meta-data#${m.name}`;
      eff.metaData.set(m.name, {
        value: m.value,
        resource: m.resource,
        attribution: attributionFor(key),
        location: appLocation(key),
      });
    }
    return eff;
  }

  // Simulated merge: union of all sources minus app removals.
  // The app (and Expo plugin) manifest has the highest merge priority: its tools:node="remove"
  // drops a library component, and tools:replace on foregroundServiceType replaces the
  // library value instead of adding to it (https://developer.android.com/build/manage-manifests).
  const ownDocs: ManifestDoc[] = [];
  if (appManifest) ownDocs.push(appManifest);
  if (expoManifest) ownDocs.push(expoManifest);
  const removedComponents = new Set<string>();
  const replacedFgsType = new Set<string>();
  for (const doc of ownDocs) {
    for (const c of doc.components) {
      const key = `${c.kind}#${c.name}`;
      if (c.toolsNode === 'remove') removedComponents.add(key);
      if (
        c.toolsNode === 'replace' ||
        /(^|,)\s*android:foregroundServiceType\s*(,|$)/.test(
          c.toolsReplace ?? ''
        )
      )
        replacedFgsType.add(key);
    }
  }
  const docs: ManifestDoc[] = [...ownDocs];
  for (const l of libraryManifests) docs.push(l.doc);
  for (const doc of docs) {
    for (const p of doc.permissions) {
      if (p.toolsNode === 'remove' || eff.removedPermissions.has(p.name))
        continue;
      const prev = eff.permissions.get(p.name);
      const key = `uses-permission#${p.name}`;
      if (!prev)
        eff.permissions.set(p.name, {
          name: p.name,
          maxSdk: p.maxSdk,
          attribution: attributionFor(key),
          location: appLocation(key),
        });
      else if (
        prev.maxSdk != null &&
        (p.maxSdk == null || p.maxSdk > prev.maxSdk)
      )
        prev.maxSdk = p.maxSdk;
    }
    for (const c of doc.components) {
      const key = `${c.kind}#${c.name}`;
      if (c.toolsNode === 'remove' || removedComponents.has(key)) continue;
      const prev = eff.components.find(
        (x) => x.kind === c.kind && x.name === c.name
      );
      if (!prev) {
        eff.components.push({
          ...c,
          foregroundServiceTypes: [...c.foregroundServiceTypes],
          actions: [...c.actions],
          properties: { ...c.properties },
          metaData: { ...c.metaData },
          attribution: attributionFor(key),
          location: appLocation(key),
        });
      } else {
        // Lower-priority declarations merge into the higher-priority one: union actions,
        // types and child elements; the earlier (higher-priority) value wins on conflicts.
        if (!replacedFgsType.has(key) || !prev.foregroundServiceTypes.length) {
          for (const t of c.foregroundServiceTypes)
            if (!prev.foregroundServiceTypes.includes(t))
              prev.foregroundServiceTypes.push(t);
        }
        for (const a of c.actions)
          if (!prev.actions.includes(a)) prev.actions.push(a);
        prev.properties = { ...c.properties, ...prev.properties };
        prev.metaData = { ...c.metaData, ...prev.metaData };
        if (prev.exported === undefined) prev.exported = c.exported;
        if (prev.permission === undefined) prev.permission = c.permission;
      }
    }
    for (const m of doc.metaData) {
      if (!eff.metaData.has(m.name)) {
        const key = `meta-data#${m.name}`;
        eff.metaData.set(m.name, {
          value: m.value,
          resource: m.resource,
          attribution: attributionFor(key),
          location: appLocation(key),
        });
      }
    }
  }
  if (expo && !appManifest && !expoManifest) {
    for (const p of (expo.config.android?.permissions as
      string[] | undefined) ?? []) {
      const name = normalizePermission(p);
      if (eff.removedPermissions.has(name) || eff.permissions.has(name))
        continue;
      const key = `uses-permission#${name}`;
      eff.permissions.set(name, {
        name,
        attribution: attributionFor(key),
        location: appLocation(key),
      });
    }
  }
  return eff;
}

export function confidenceOfManifest(p: ProjectModel): Confidence {
  if (p.android.effective.source === 'merged') return 'high';
  if (p.android.appManifest) return 'medium';
  return p.expo?.source === 'cli-introspect' ? 'medium' : 'low';
}

/**
 * Our own Expo config plugin (plugin/src/android.ts) adds restricted permissions behind
 * opt-in flags. Name the flag instead of the generated AndroidManifest.xml, which
 * `expo prebuild` rewrites. With no manifest at all (managed, static app.json) the
 * flags still tell exactly which permissions the build will contain.
 */
export const OWN_PLUGIN = 'react-native-push-doctor';
export const OWN_PLUGIN_META: Record<string, string> = {
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS':
    'com.pushdoctor.allow_battery_exemption_request',
  'android.permission.USE_FULL_SCREEN_INTENT':
    'com.pushdoctor.allow_full_screen_intent',
  'android.permission.SCHEDULE_EXACT_ALARM': 'com.pushdoctor.allow_exact_alarm',
  'android.permission.USE_EXACT_ALARM': 'com.pushdoctor.allow_exact_alarm',
};

export function ownPluginFlagPermissions(
  props: unknown
): { flag: string; value: string; permission: string }[] {
  if (!props || typeof props !== 'object') return [];
  const p = props as Record<string, unknown>;
  const out: { flag: string; value: string; permission: string }[] = [];
  if (p.batteryExemptionRequest)
    out.push({
      flag: 'batteryExemptionRequest',
      value: String(p.batteryExemptionRequest),
      permission: 'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    });
  if (p.fullScreenIntent)
    out.push({
      flag: 'fullScreenIntent',
      value: String(p.fullScreenIntent),
      permission: 'android.permission.USE_FULL_SCREEN_INTENT',
    });
  if (p.exactAlarm === 'schedule' || p.exactAlarm === 'use')
    out.push({
      flag: 'exactAlarm',
      value: p.exactAlarm,
      permission:
        p.exactAlarm === 'use'
          ? 'android.permission.USE_EXACT_ALARM'
          : 'android.permission.SCHEDULE_EXACT_ALARM',
    });
  return out;
}

function applyOwnPluginFlags(
  eff: EffectiveManifest,
  root: string,
  expo: ExpoInfo | undefined,
  haveManifest: boolean
): void {
  if (!expo) return;
  const flags = ownPluginFlagPermissions(expo.pluginProps[OWN_PLUGIN]);
  if (!flags.length) return;
  const file = expo.file ?? 'app.json';
  const lines = (readText(path.join(root, file)) ?? '').split(/\r?\n/);
  const lineOf = (flag: string) => {
    const re = new RegExp(`["']?\\b${flag}\\b["']?\\s*:`);
    const i = lines.findIndex((l) => re.test(l));
    return i >= 0 ? i + 1 : undefined;
  };
  for (const f of flags) {
    if (eff.removedPermissions.has(f.permission)) continue;
    const line = lineOf(f.flag);
    const attribution: Attribution = {
      library: `${OWN_PLUGIN} config plugin flag "${f.flag}" (${file})`,
      file,
      ...(line ? { line } : {}),
      via: 'expo-plugin',
    };
    const location: Location = { file, ...(line ? { line } : {}) };
    const pluginFlag = { flag: f.flag, value: f.value, file, line };
    const prev = eff.permissions.get(f.permission);
    if (prev) {
      // The generated app manifest (or Expo's plugin output) is ours; other libraries stay.
      const others = prev.attribution.filter(
        (a) =>
          a.library !== 'app' &&
          !a.library.startsWith('app config') &&
          !a.library.startsWith('unknown')
      );
      prev.attribution = [attribution, ...others];
      prev.location = location;
      prev.pluginFlag = pluginFlag;
    } else if (!haveManifest) {
      eff.permissions.set(f.permission, {
        name: f.permission,
        attribution: [attribution],
        location,
        pluginFlag,
      });
    }
  }
}
