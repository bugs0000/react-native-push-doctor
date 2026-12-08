#!/usr/bin/env node
/**
 * Regenerate the <queries><package/> block in android/src/main/AndroidManifest.xml
 * from the android-oem-settings dataset (real package names only).
 * Usage: node scripts/gen-queries.mjs [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const datasetPath = require.resolve('android-oem-settings/dataset.json');
const dataset = JSON.parse(readFileSync(datasetPath, 'utf8'));

export function packagesOf(ds) {
  const set = new Set();
  const all = [...Object.values(ds.makers).flatMap((m) => m.candidates), ...ds.aosp.candidates];
  for (const c of all) {
    if (c.intent.component && c.intent.component.package !== 'com.android.settings') set.add(c.intent.component.package);
    if (c.intent.launchPackage) set.add(c.intent.launchPackage);
  }
  return [...set].sort();
}

const manifestPath = join(here, '..', 'android', 'src', 'main', 'AndroidManifest.xml');
const xml = readFileSync(manifestPath, 'utf8');
const begin = '<!-- BEGIN GENERATED OEM PACKAGES -->';
const end = '<!-- END GENERATED OEM PACKAGES -->';
const i = xml.indexOf(begin);
const j = xml.indexOf(end);
const block = packagesOf(dataset).map((p) => `    <package android:name="${p}" />`).join('\n');
const next = `${xml.slice(0, i + begin.length)}\n${block}\n    ${xml.slice(j)}`;
if (process.argv.includes('--check')) {
  if (next !== xml) {
    console.error('AndroidManifest <queries> is stale: run node scripts/gen-queries.mjs');
    process.exit(1);
  }
  console.log('queries up to date');
} else {
  writeFileSync(manifestPath, next);
  console.log(`wrote ${packagesOf(dataset).length} packages`);
}
