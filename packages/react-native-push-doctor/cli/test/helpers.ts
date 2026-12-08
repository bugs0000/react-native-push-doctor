import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { runCheck, runPayloadLint, type CheckOptions } from '../src/run';
import type { Profile } from '../src/types';

export const NOW = new Date('2026-12-08T00:00:00Z');
export const FIXTURES = path.join(__dirname, 'fixtures');

const tmpRoots: string[] = [];
export function tmpDir(prefix = 'pd-'): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpRoots.push(d);
  return d;
}
export function cleanupTmp(): void {
  for (const d of tmpRoots.splice(0))
    fs.rmSync(d, { recursive: true, force: true });
}

/** Write a project from a { relativePath: content } map. */
export function makeProject(files: Record<string, string>): string {
  const root = tmpDir();
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return root;
}

/**
 * Copy a committed fixture into a temp dir. Git ignores node_modules/ and build/
 * dirs, so fixtures store them as _node_modules/ and _build/ and they are renamed here.
 */
export function materialize(name: string): string {
  const root = tmpDir(`pd-${name}-`);
  const copy = (src: string, dst: string) => {
    fs.mkdirSync(dst, { recursive: true });
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
      const target =
        e.name === '_node_modules'
          ? 'node_modules'
          : e.name === '_build'
            ? 'build'
            : e.name;
      if (e.isDirectory()) copy(path.join(src, e.name), path.join(dst, target));
      else {
        // Merger reports hold absolute build paths: __ROOT__ stands for the project root.
        const text = fs.readFileSync(path.join(src, e.name), 'utf8');
        fs.writeFileSync(
          path.join(dst, target),
          text.split('__ROOT__').join(root)
        );
      }
    }
  };
  copy(path.join(FIXTURES, name), root);
  // Same mtime everywhere so "merged manifest is stale" never depends on copy order.
  const t = new Date('2026-01-01T00:00:00Z');
  const touch = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) touch(p);
      fs.utimesSync(p, t, t);
    }
  };
  touch(root);
  return root;
}

export const perm = (p: string) =>
  p.includes('.') ? p : `android.permission.${p}`;

export function manifest(
  perms: string[],
  app = '',
  opts: { tools?: boolean; pkg?: string } = {}
): string {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<manifest xmlns:android="http://schemas.android.com/apk/res/android"${opts.tools ? ' xmlns:tools="http://schemas.android.com/tools"' : ''}${opts.pkg ? ` package="${opts.pkg}"` : ''}>`,
    ...perms.map((p) =>
      p.startsWith('<')
        ? `    ${p}`
        : `    <uses-permission android:name="${perm(p)}" />`
    ),
    '    <application android:name=".MainApplication">',
    app,
    '    </application>',
    '</manifest>',
    '',
  ].join('\n');
}

export const pkg = (deps: Record<string, string>) =>
  JSON.stringify(
    { name: 'fixture-app', version: '1.0.0', dependencies: deps },
    null,
    2
  );

export interface BareOpts {
  deps?: Record<string, string>;
  app?: string;
  target?: number;
  compile?: number;
  gradle?: boolean;
  files?: Record<string, string>;
}

export function bare(
  perms: string[],
  o: BareOpts = {}
): Record<string, string> {
  const files: Record<string, string> = {
    'package.json': pkg(
      o.deps ?? {
        'react-native': '0.81.0',
        'react-native-push-doctor': '0.1.0',
      }
    ),
    'android/app/src/main/AndroidManifest.xml': manifest(perms, o.app ?? ''),
  };
  if (o.gradle !== false) {
    files['android/app/build.gradle'] =
      `android {\n    compileSdk ${o.compile ?? o.target ?? 36}\n    defaultConfig {\n        targetSdkVersion ${o.target ?? 36}\n    }\n}\n`;
  }
  return { ...files, ...(o.files ?? {}) };
}

export function lib(
  name: string,
  perms: string[],
  app = ''
): Record<string, string> {
  return {
    [`node_modules/${name}/package.json`]: JSON.stringify({
      name,
      version: '1.2.3',
    }),
    [`node_modules/${name}/android/src/main/AndroidManifest.xml`]: manifest(
      perms,
      app
    ),
  };
}

export const plist = (body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n${body}\n</dict>\n</plist>\n`;

export function ios(
  o: {
    entitlements?: string;
    infoPlist?: string;
    gsi?: boolean;
    nse?: boolean;
  } = {}
): Record<string, string> {
  const f: Record<string, string> = {
    'ios/App/AppDelegate.swift': '// app delegate\n',
    'ios/App/Info.plist': plist(
      o.infoPlist ?? '<key>CFBundleExecutable</key>\n<string>App</string>'
    ),
  };
  if (o.entitlements !== undefined)
    f['ios/App/App.entitlements'] = plist(o.entitlements);
  if (o.gsi)
    f['ios/App/GoogleService-Info.plist'] = plist(
      '<key>GCM_SENDER_ID</key>\n<string>1</string>'
    );
  if (o.nse) {
    f['ios/NotificationService/Info.plist'] = plist(
      '<key>NSExtension</key>\n<dict>\n<key>NSExtensionPointIdentifier</key>\n<string>com.apple.usernotifications.service</string>\n</dict>'
    );
  }
  return f;
}

export async function check(
  root: string,
  o: Partial<CheckOptions> & { profiles?: Profile[] } = {}
) {
  return runCheck({
    root,
    allowExec: false,
    configFile: false,
    now: NOW,
    policyCacheDir: path.join(root, '.no-cache'),
    ...o,
  });
}

export async function lint(json: unknown, o: { profiles?: Profile[] } = {}) {
  const root = tmpDir();
  return runPayloadLint({
    root,
    file: 'payload.json',
    text: typeof json === 'string' ? json : JSON.stringify(json, null, 2),
    configFile: false,
    now: NOW,
    policyCacheDir: path.join(root, '.no-cache'),
    ...o,
  });
}
