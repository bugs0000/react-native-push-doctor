/** iOS project facts: Info.plist, entitlements, GoogleService-Info.plist, Notification Service Extension. */
import * as path from 'path';
import { findFiles, isDir, readText, rel } from './fsutil';
import { parsePlist, type PlistValue } from './plist';

export interface PlistFile {
  file: string;
  raw: string;
  data: Record<string, PlistValue>;
}

export interface IosInfo {
  present: boolean;
  appInfoPlist?: PlistFile;
  appEntitlements?: PlistFile;
  /** All extension Info.plists that are Notification Service Extensions. */
  nseTargets: string[];
  googleServiceInfoPlist?: string;
  parseErrors: { file: string; message: string }[];
}

const NSE_POINT = 'com.apple.usernotifications.service';

export function loadIos(root: string): IosInfo {
  const iosDir = path.join(root, 'ios');
  const info: IosInfo = {
    present: isDir(iosDir),
    nseTargets: [],
    parseErrors: [],
  };
  if (!info.present) return info;
  // Xcode names test bundles <Target>Tests / <Target>UITests; an app target may contain "Test" (SpeedTest).
  const skip = (f: string) =>
    /[\\/](build|DerivedData|Pods)[\\/]/.test(f) ||
    /[\\/][^\\/]*Tests[\\/]/.test(f);

  const read = (f: string): PlistFile | undefined => {
    const raw = readText(f);
    if (raw == null) return undefined;
    try {
      const data = parsePlist(raw);
      return {
        file: rel(root, f),
        raw,
        data: (data && typeof data === 'object' && !Array.isArray(data)
          ? data
          : {}) as Record<string, PlistValue>,
      };
    } catch (e) {
      info.parseErrors.push({
        file: rel(root, f),
        message: (e as Error).message,
      });
      return undefined;
    }
  };

  const plists = findFiles(iosDir, (n) => n === 'Info.plist', 3).filter(
    (f) => !skip(f)
  );
  const appCandidates: PlistFile[] = [];
  for (const f of plists) {
    const p = read(f);
    if (!p) continue;
    const ext = p.data.NSExtension as Record<string, PlistValue> | undefined;
    if (ext && typeof ext === 'object') {
      if (ext.NSExtensionPointIdentifier === NSE_POINT)
        info.nseTargets.push(path.basename(path.dirname(f)));
      continue;
    }
    appCandidates.push(p);
  }
  // Prefer the plist that sits next to an AppDelegate.
  appCandidates.sort(
    (a, b) => score(root, b) - score(root, a) || (a.file < b.file ? -1 : 1)
  );
  info.appInfoPlist = appCandidates[0];

  const ents = findFiles(iosDir, (n) => n.endsWith('.entitlements'), 3).filter(
    (f) => !skip(f)
  );
  const appDir = info.appInfoPlist
    ? path.dirname(info.appInfoPlist.file)
    : undefined;
  const parsedEnts = ents.map(read).filter((x): x is PlistFile => !!x);
  info.appEntitlements =
    parsedEnts.find((e) => appDir && path.dirname(e.file) === appDir) ??
    parsedEnts.find(
      (e) => !info.nseTargets.some((t) => e.file.includes(`/${t}/`))
    );

  const gsi = findFiles(
    iosDir,
    (n) => n === 'GoogleService-Info.plist',
    3
  ).filter((f) => !skip(f));
  if (gsi[0]) info.googleServiceInfoPlist = rel(root, gsi[0]);
  return info;
}

function score(root: string, p: PlistFile): number {
  const dir = path.join(root, path.dirname(p.file));
  let s = 0;
  for (const n of [
    'AppDelegate.swift',
    'AppDelegate.mm',
    'AppDelegate.m',
    'main.m',
  ]) {
    if (readText(path.join(dir, n)) != null) s += 2;
  }
  if (p.data.CFBundleExecutable) s += 1;
  return s;
}
