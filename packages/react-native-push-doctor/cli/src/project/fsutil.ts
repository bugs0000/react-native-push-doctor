import * as fs from 'fs';
import * as path from 'path';

export function readText(file: string): string | undefined {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

export function readJson<T = unknown>(file: string): T | undefined {
  const t = readText(file);
  if (t == null) return undefined;
  try {
    return JSON.parse(t) as T;
  } catch {
    return undefined;
  }
}

export function exists(p: string): boolean {
  try {
    fs.statSync(p);
    return true;
  } catch {
    return false;
  }
}

export function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export function listDir(p: string): string[] {
  try {
    return fs.readdirSync(p).sort();
  } catch {
    return [];
  }
}

export function mtime(p: string): number {
  try {
    return fs.statSync(p).mtimeMs;
  } catch {
    return 0;
  }
}

/** Project-relative path with forward slashes. Paths outside the root stay absolute. */
export function rel(root: string, file: string): string {
  const r = path.relative(root, file);
  if (r.startsWith('..') || path.isAbsolute(r))
    return file.split(path.sep).join('/');
  return r.split(path.sep).join('/');
}

/** Recursively collect files named `name` under `dir`, depth-limited (no fs.readdir recursive: Node 18). */
export function findFiles(
  dir: string,
  match: (name: string) => boolean,
  maxDepth = 6
): string[] {
  const out: string[] = [];
  const walk = (d: string, depth: number) => {
    if (depth > maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name === 'node_modules' || e.name === '.git' || e.name === 'Pods')
          continue;
        walk(full, depth + 1);
      } else if (match(e.name)) out.push(full);
    }
  };
  walk(dir, 0);
  return out;
}

/** Resolve `node_modules/<pkg>` walking up from `from` (monorepo hoisting). */
export function resolvePackageDir(
  from: string,
  pkg: string
): string | undefined {
  let dir = path.resolve(from);
  for (;;) {
    const cand = path.join(dir, 'node_modules', pkg);
    if (exists(path.join(cand, 'package.json'))) return cand;
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}
