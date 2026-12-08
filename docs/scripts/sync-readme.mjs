#!/usr/bin/env node
/**
 * Single source for the docs that ship to npm.
 *
 *   node docs/scripts/sync-readme.mjs          write the generated files
 *   node docs/scripts/sync-readme.mjs --check  exit 1 if a generated file is stale (CI)
 *
 * 1. README.md (repo root, what GitHub shows) -> packages/react-native-push-doctor/README.md
 *    (what npm shows). Repo-relative links become https://github.com/... and images become
 *    https://raw.githubusercontent.com/..., because npm cannot resolve "../" or files outside
 *    the package.
 * 2. llms-full.txt (llmstxt.org "full" variant) at the repo root and in every package:
 *    the relevant Markdown docs concatenated, links made absolute.
 *
 * Zero dependencies. Node 18+.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO = 'farisbasha/react-native-push-doctor';
const BRANCH = 'main';
const BLOB = `https://github.com/${REPO}/blob/${BRANCH}/`;
const TREE = `https://github.com/${REPO}/tree/${BRANCH}/`;
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
const CHECK = process.argv.includes('--check');

/** Files this script writes; links to them are valid even before the first run. */
const GENERATED = new Set([
  'llms-full.txt',
  'packages/react-native-push-doctor/README.md',
  'packages/react-native-push-doctor/llms-full.txt',
  'packages/android-oem-settings/llms-full.txt',
  'packages/react-native-push-doctor-miui/llms-full.txt',
]);

const GENERATED_NOTE = (src) =>
  `<!-- Generated from ${src} by docs/scripts/sync-readme.mjs. Edit ${src}, then run: node docs/scripts/sync-readme.mjs -->\n\n`;

/** Turn a link target relative to `fromDir` (repo-relative dir) into an absolute URL. */
function absolutise(target, fromDir, isImage) {
  if (/^(https?:|mailto:|#|data:)/i.test(target)) return target;
  const [pathPart, hash = ''] = target.split('#');
  if (!pathPart) return target;
  const repoPath = posix.normalize(posix.join(fromDir, pathPart)).replace(/^\.\//, '');
  if (repoPath.startsWith('..')) {
    throw new Error(`Link escapes the repo: ${target} (from ${fromDir || '.'})`);
  }
  const onDisk = join(ROOT, repoPath);
  if (GENERATED.has(repoPath)) {
    return (isImage ? RAW : BLOB) + repoPath + (hash ? `#${hash}` : '');
  }
  if (!existsSync(onDisk)) {
    throw new Error(`Broken relative link: ${target} (from ${fromDir || '.'}) -> ${repoPath}`);
  }
  const isDir = statSync(onDisk).isDirectory();
  const base = isImage ? RAW : isDir ? TREE : BLOB;
  return base + repoPath + (hash ? `#${hash}` : '');
}

const IMAGE_EXT = /\.(png|jpe?g|gif|svg|webp|avif)$/i;

/** Rewrite Markdown links/images and HTML src/href attributes outside fenced code blocks. */
function rewrite(markdown, fromDir) {
  const parts = markdown.split(/(^```[\s\S]*?^```)/m);
  return parts
    .map((chunk, i) => {
      if (i % 2 === 1) return chunk; // fenced code block
      return chunk
        // `](target)` also covers nested badges such as [![alt](img)](./LICENSE).
        .replace(/\]\(([^)\s]+)(\s+"[^"]*")?\)/g, (m, target, title = '') =>
          `](${absolutise(target, fromDir, IMAGE_EXT.test(target.split('#')[0]))}${title})`
        )
        // srcset may hold "a.png 1x, b.png 2x": rewrite each URL, keep the descriptors.
        .replace(/\bsrcset="([^"]+)"/g, (m, value) =>
          `srcset="${value
            .split(',')
            .map((entry) => {
              const [url, ...descriptor] = entry.trim().split(/\s+/);
              return [absolutise(url, fromDir, true), ...descriptor].join(' ');
            })
            .join(', ')}"`
        )
        .replace(/\b(src|href)="([^"]+)"/g, (m, attr, target) =>
          `${attr}="${absolutise(target, fromDir, attr !== 'href' || IMAGE_EXT.test(target))}"`
        );
    })
    .join('');
}

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const dirOf = (p) => {
  const d = posix.dirname(p);
  return d === '.' ? '' : d;
};
const absDoc = (p) => rewrite(read(p), dirOf(p));

function fullText(title, summary, docs) {
  let out = `# ${title}\n\n> ${summary}\n\n`;
  out += `This file is the "full" variant from https://llmstxt.org: every listed document, concatenated, with absolute links.\n`;
  out += `Source: https://github.com/${REPO}\n\n`;
  for (const p of docs) {
    out += `\n---\n\n<!-- file: ${p} -->\n\n${absDoc(p).trim()}\n`;
  }
  return out;
}

const outputs = new Map();

// 1. npm README for the main package
outputs.set(
  'packages/react-native-push-doctor/README.md',
  GENERATED_NOTE('README.md') + absDoc('README.md')
);

// 2. llms-full.txt files
const MAIN_SUMMARY =
  'Find out why push notifications do not arrive on a React Native user\'s phone (Android OEM battery killers on Xiaomi/HyperOS, Samsung, OPPO, vivo, Huawei, Honor, OnePlus; blocked channels; POST_NOTIFICATIONS; FCM high priority downgraded; iOS Focus, Scheduled Summary, provisional) and fix it in one tap. TurboModule + Expo config plugin + drop-in UI + Google Play policy lint CLI.';

outputs.set(
  'llms-full.txt',
  fullText('react-native-push-doctor (monorepo)', MAIN_SUMMARY, [
    'README.md',
    'AGENTS.md',
    'packages/react-native-push-doctor/cli/README.md',
    'packages/android-oem-settings/README.md',
    'packages/react-native-push-doctor-miui/README.md',
    'CONTRIBUTING.md',
    'CHANGELOG.md',
  ])
);
outputs.set(
  'packages/react-native-push-doctor/llms-full.txt',
  fullText('react-native-push-doctor', MAIN_SUMMARY, [
    'README.md',
    'packages/react-native-push-doctor/AGENTS.md',
    'packages/react-native-push-doctor/cli/README.md',
    'packages/react-native-push-doctor/CHANGELOG.md',
  ])
);
outputs.set(
  'packages/android-oem-settings/llms-full.txt',
  fullText(
    'android-oem-settings',
    'Versioned, sourced dataset (CC BY 4.0) + MIT TypeScript helpers: which Android settings screen (autostart, battery optimisation, background activity, app launch, sleeping apps) to open on Xiaomi/HyperOS/MIUI, Samsung One UI, OPPO/ColorOS, realme, OnePlus, vivo/iQOO, Huawei, Honor and 20+ more makers, with ordered fallbacks and ROM detection.',
    [
      'packages/android-oem-settings/README.md',
      'packages/android-oem-settings/AGENTS.md',
      'packages/android-oem-settings/CONTRIBUTING.md',
      'packages/android-oem-settings/CHANGELOG.md',
    ]
  )
);
outputs.set(
  'packages/react-native-push-doctor-miui/llms-full.txt',
  fullText(
    'react-native-push-doctor-miui',
    'Opt-in React Native add-on that checks the Xiaomi MIUI / HyperOS Autostart permission programmatically through narrowly scoped non-SDK calls and returns "unknown" instead of guessing. Plugs into react-native-push-doctor diagnose() as a probe.',
    [
      'packages/react-native-push-doctor-miui/README.md',
      'packages/react-native-push-doctor-miui/AGENTS.md',
      'packages/react-native-push-doctor-miui/CHANGELOG.md',
    ]
  )
);

// 3. Claude Code skills: the root skills/ folder is the source; each package ships its own copies.
const SKILL_TARGETS = {
  'react-native-push-doctor': ['packages/react-native-push-doctor/skills/react-native-push-doctor/SKILL.md'],
  'debug-push-notifications': ['packages/react-native-push-doctor/skills/debug-push-notifications/SKILL.md'],
  'play-policy-push-permissions': [
    'packages/react-native-push-doctor/skills/play-policy-push-permissions/SKILL.md',
  ],
  'android-oem-settings': ['packages/android-oem-settings/skills/android-oem-settings/SKILL.md'],
  'react-native-push-doctor-miui': ['packages/react-native-push-doctor-miui/skills/react-native-push-doctor-miui/SKILL.md'],
};
for (const [name, targets] of Object.entries(SKILL_TARGETS)) {
  const src = read(`skills/${name}/SKILL.md`);
  for (const t of targets) outputs.set(t, src);
}

let stale = 0;
for (const [p, content] of outputs) {
  const full = join(ROOT, p);
  const current = existsSync(full) ? readFileSync(full, 'utf8') : null;
  if (current === content) continue;
  if (CHECK) {
    stale++;
    console.error(`stale: ${p} (run: node docs/scripts/sync-readme.mjs)`);
  } else {
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
    console.log(`wrote ${relative(ROOT, full)}`);
  }
}
if (CHECK && stale) process.exit(1);
if (CHECK) console.log('docs in sync');
