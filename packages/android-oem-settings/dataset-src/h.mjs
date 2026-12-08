/**
 * Tiny authoring helpers for dataset-src/*.mjs. Output is resolved by
 * scripts/build-dataset.mjs into the frozen schema (schema/dataset.schema.json).
 */

export const DEFAULT = 'android.intent.category.DEFAULT';

/**
 * Cite a line in a source file from refs.mjs FILES.
 * @param {string} key FILES key
 * @param {string} needle exact substring on the cited line
 * @param {string} [note]
 * @param {{after?: string}} [opts] start searching after the first line containing `after`
 */
export function src(key, needle, note, opts = {}) {
  return { kind: 'file', key, needle, note, after: opts.after };
}

/** Cite a web page / doc / issue from refs.mjs PAGES. */
export function page(key, note, anchor) {
  return { kind: 'page', key, note, anchor };
}

/** Explicit component intent. */
export function comp(pkg, cls, more = {}) {
  return { component: { package: pkg, class: cls }, ...more };
}

/** Action intent. */
export function act(action, more = {}) {
  return { action, ...more };
}

/** Launch intent of a package. */
export function launch(pkg) {
  return { launchPackage: pkg };
}

export const str = (key, value) => ({ key, type: 'string', value });
export const bool = (key, value) => ({ key, type: 'boolean', value });
export const strList = (key, value) => ({ key, type: 'string-array-list', value });
export const bundle = (key, value) => ({ key, type: 'bundle', value });

/**
 * A candidate. `verified` is always [] here: R7, only a real-device open
 * counts, and those records are added by scripts/verify-on-device.mjs --apply.
 */
export function cand(c) {
  return { ...c, verified: [] };
}
