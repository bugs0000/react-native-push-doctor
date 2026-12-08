/**
 * PD_RESULT logcat protocol (example app automation mode <-> adb scripts).
 *
 * Logcat cuts one entry at about 4 KB, and a full DiagnosisReport is far
 * larger, so every payload is JSON-encoded, cut into pieces of at most
 * CHUNK chars, and each piece is written as ONE ASCII-only line:
 *
 *   PD_RESULT {"v":1,"run":"r8f2k","seq":3,"kind":"report","i":1,"n":4,"data":"..."}
 *
 * A payload that fits in one piece is the same line with n = 1. The final
 * line of every command is kind "done" (or "error"). decode() rebuilds the
 * payloads from any mix of lines (other log noise is ignored).
 *
 * Plain CommonJS with no React Native imports: bundled by Metro into the app
 * and required by scripts/pd-run.mjs + jest.
 */
'use strict';

const PREFIX = 'PD_RESULT ';
const VERSION = 1;
/** Raw JSON chars per line; stays far below the logcat entry limit even when escaped. */
const CHUNK = 1500;

/** Escape every non-ASCII char so the byte length equals the char length. */
function ascii(s) {
  return s.replace(/[\u007f-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

/**
 * Encode one payload into log lines.
 * @param {{run: string, seq: number, kind: string, payload: unknown, chunk?: number}} msg
 * @returns {string[]}
 */
function encode(msg) {
  const size = msg.chunk || CHUNK;
  const json = JSON.stringify(msg.payload === undefined ? null : msg.payload);
  const n = Math.max(1, Math.ceil(json.length / size));
  const lines = [];
  for (let i = 0; i < n; i++) {
    const data = json.slice(i * size, (i + 1) * size);
    lines.push(
      PREFIX +
        ascii(JSON.stringify({ v: VERSION, run: msg.run, seq: msg.seq, kind: msg.kind, i: i + 1, n, data }))
    );
  }
  return lines;
}

/** Parse one log line (any logcat format: the prefix may be anywhere). */
function parseLine(line) {
  const at = line.indexOf(PREFIX);
  if (at < 0) return null;
  try {
    const m = JSON.parse(line.slice(at + PREFIX.length).trim());
    if (!m || m.v !== VERSION || typeof m.data !== 'string') return null;
    return m;
  } catch {
    return null;
  }
}

/**
 * Rebuild payloads from log lines.
 * @param {Iterable<string>} lines
 * @param {{run?: string}} [filter]
 * @returns {{run: string, seq: number, kind: string, payload: unknown, complete: boolean}[]}
 */
function decode(lines, filter = {}) {
  const groups = new Map();
  for (const line of lines) {
    const m = parseLine(line);
    if (!m || (filter.run && m.run !== filter.run)) continue;
    const key = m.run + '#' + m.seq;
    let g = groups.get(key);
    if (!g) {
      g = { run: m.run, seq: m.seq, kind: m.kind, n: m.n, parts: new Map() };
      groups.set(key, g);
    }
    g.parts.set(m.i, m.data);
  }
  const out = [];
  for (const g of groups.values()) {
    const complete = g.parts.size === g.n;
    let payload = null;
    if (complete) {
      let json = '';
      for (let i = 1; i <= g.n; i++) json += g.parts.get(i);
      try {
        payload = JSON.parse(json);
      } catch {
        payload = null;
      }
    }
    out.push({ run: g.run, seq: g.seq, kind: g.kind, payload, complete });
  }
  return out.sort((a, b) => (a.run === b.run ? a.seq - b.seq : a.run < b.run ? -1 : 1));
}

module.exports = { PREFIX, VERSION, CHUNK, encode, decode, parseLine };
