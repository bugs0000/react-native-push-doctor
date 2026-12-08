/**
 * AndroidManifest.xml model + manifest-merger blame report parser.
 * Docs: https://developer.android.com/build/manage-manifests (merge rules, tools:node, merger report)
 */
import { parseXml, type XmlElement } from './xml';

export interface PermDecl {
  name: string;
  element: 'uses-permission' | 'uses-permission-sdk-23';
  maxSdk?: number;
  toolsNode?: string;
  line: number;
  column: number;
}

export type ComponentKind = 'service' | 'receiver' | 'activity' | 'provider';

export interface ComponentDecl {
  kind: ComponentKind;
  /** Fully-qualified when the manifest has a package and the name starts with '.' */
  name: string;
  exported?: boolean;
  foregroundServiceTypes: string[];
  actions: string[];
  permission?: string;
  /** <property android:name android:value> children (e.g. PROPERTY_SPECIAL_USE_FGS_SUBTYPE). */
  properties: Record<string, string>;
  metaData: Record<string, string>;
  toolsNode?: string;
  /** tools:replace attribute list (e.g. "android:foregroundServiceType"). */
  toolsReplace?: string;
  line: number;
  column: number;
}

export interface MetaDecl {
  name: string;
  value?: string;
  resource?: string;
  line: number;
}

export interface ManifestDoc {
  /** Project-relative path. */
  file: string;
  raw: string;
  root: XmlElement;
  packageName?: string;
  permissions: PermDecl[];
  components: ComponentDecl[];
  /** <application>-level meta-data. */
  metaData: MetaDecl[];
  usesSdk?: { minSdk?: number; targetSdk?: number; line: number };
  hasToolsNamespace: boolean;
  applicationLine?: number;
}

const A = (el: XmlElement, k: string) => el.attrs[`android:${k}`];

function int(v: string | undefined): number | undefined {
  if (v == null) return undefined;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : undefined;
}

export function parseManifest(raw: string, file: string): ManifestDoc {
  const root = parseXml(raw);
  if (root.name !== 'manifest') {
    throw new Error(
      `${file}: root element is <${root.name}>, expected <manifest>`
    );
  }
  const packageName = root.attrs.package;
  const qualify = (name: string) =>
    name.startsWith('.') && packageName ? packageName + name : name;

  const doc: ManifestDoc = {
    file,
    raw,
    root,
    packageName,
    permissions: [],
    components: [],
    metaData: [],
    hasToolsNamespace: Object.keys(root.attrs).some(
      (k) =>
        k.startsWith('xmlns:') &&
        root.attrs[k] === 'http://schemas.android.com/tools'
    ),
  };
  for (const el of root.children) {
    if (el.name === 'uses-permission' || el.name === 'uses-permission-sdk-23') {
      const name = A(el, 'name');
      if (!name) continue;
      doc.permissions.push({
        name,
        element: el.name,
        maxSdk: int(A(el, 'maxSdkVersion')),
        toolsNode: el.attrs['tools:node'],
        line: el.line,
        column: el.column,
      });
    } else if (el.name === 'uses-sdk') {
      doc.usesSdk = {
        minSdk: int(A(el, 'minSdkVersion')),
        targetSdk: int(A(el, 'targetSdkVersion')),
        line: el.line,
      };
    } else if (el.name === 'application') {
      doc.applicationLine = el.line;
      for (const c of el.children) {
        if (c.name === 'meta-data') {
          const name = A(c, 'name');
          if (name) {
            doc.metaData.push({
              name,
              value: A(c, 'value'),
              resource: A(c, 'resource'),
              line: c.line,
            });
          }
          continue;
        }
        if (
          c.name !== 'service' &&
          c.name !== 'receiver' &&
          c.name !== 'activity' &&
          c.name !== 'activity-alias' &&
          c.name !== 'provider'
        ) {
          continue;
        }
        const name = A(c, 'name');
        if (!name) continue;
        const actions: string[] = [];
        const properties: Record<string, string> = {};
        const metaData: Record<string, string> = {};
        for (const cc of c.children) {
          if (cc.name === 'intent-filter') {
            for (const a of cc.children) {
              if (a.name === 'action' && A(a, 'name'))
                actions.push(A(a, 'name')!);
            }
          } else if (cc.name === 'property' && A(cc, 'name')) {
            properties[A(cc, 'name')!] =
              A(cc, 'value') ?? A(cc, 'resource') ?? '';
          } else if (cc.name === 'meta-data' && A(cc, 'name')) {
            metaData[A(cc, 'name')!] =
              A(cc, 'value') ?? A(cc, 'resource') ?? '';
          }
        }
        const exported = A(c, 'exported');
        const fgs = A(c, 'foregroundServiceType');
        doc.components.push({
          kind:
            c.name === 'activity-alias'
              ? 'activity'
              : (c.name as ComponentKind),
          name: qualify(name),
          exported: exported == null ? undefined : exported === 'true',
          foregroundServiceTypes: fgs
            ? fgs
                .split('|')
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
          actions,
          permission: A(c, 'permission'),
          properties,
          metaData,
          toolsNode: c.attrs['tools:node'],
          toolsReplace: c.attrs['tools:replace'],
          line: c.line,
          column: c.column,
        });
      }
    }
  }
  return doc;
}

// ---------------------------------------------------------------------------
// Manifest merger blame report (app/build/outputs/logs/manifest-merger-<variant>-report.txt)
// ---------------------------------------------------------------------------

export interface BlameEntry {
  /** e.g. `[:react-native-notify-kit]`, `[com.google.firebase:firebase-messaging:24.1.0]`, or '' for the app. */
  origin: string;
  path?: string;
  line?: number;
  action: 'ADDED' | 'MERGED' | 'REJECTED' | 'INJECTED';
}

/** Map key: `uses-permission#android.permission.X`, `service#com.foo.Bar`, ... */
export type BlameMap = Map<string, BlameEntry[]>;

const BLAME_LINE =
  /^(ADDED|MERGED|REJECTED|INJECTED) from (?:(\[[^\]]*\])\s+)?(.+?)(?::(\d+):\d+(?:-\d+(?::\d+)?)?)?\s*$/;

export function parseMergerReport(text: string): BlameMap {
  const map: BlameMap = new Map();
  let current: string | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    if (/^\s/.test(rawLine)) continue; // attribute-level lines are indented
    const m = BLAME_LINE.exec(rawLine);
    if (m) {
      if (!current) continue;
      const entry: BlameEntry = {
        action: m[1] as BlameEntry['action'],
        origin: m[2] ?? '',
        path: m[3],
        line: m[4] ? parseInt(m[4], 10) : undefined,
      };
      let list = map.get(current);
      if (!list) map.set(current, (list = []));
      list.push(entry);
      continue;
    }
    if (rawLine.startsWith('--')) continue;
    current = rawLine.trim();
  }
  return map;
}

/** Turn a blame origin into a readable library name. */
export function libraryFromBlame(e: BlameEntry): string {
  const o = e.origin.replace(/^\[|\]$/g, '');
  if (o.startsWith(':')) return o.slice(1);
  if (o) {
    // maven coordinate group:artifact:version -> group:artifact
    const parts = o.split(':');
    return parts.length >= 2 ? `${parts[0]}:${parts[1]}` : o;
  }
  if (e.path) {
    const nm = /node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(
      e.path.replace(/\\/g, '/')
    );
    if (nm) return nm[1]!;
  }
  return 'app';
}
