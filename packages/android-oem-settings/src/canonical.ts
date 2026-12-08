/**
 * Canonical JSON for dataset signing (FROZEN CONTRACT).
 *
 * Algorithm (a JCS / RFC 8785 subset that is exact for this schema, which
 * only holds strings, booleans, integers, arrays and objects):
 *   1. Remove the top-level "signature" member.
 *   2. Serialise recursively with object keys sorted by UTF-16 code unit
 *      order (JavaScript default sort), no whitespace, arrays in order,
 *      strings and numbers exactly as JSON.stringify writes them.
 *      `undefined` members are dropped (as JSON.stringify does).
 *   3. Encode the resulting string as UTF-8. Those bytes are signed with
 *      ed25519; the base64 signature goes in signature.value.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new TypeError('canonicalJson: non-finite number');
    }
    const s = JSON.stringify(value);
    if (s === undefined) {
      throw new TypeError('canonicalJson: unsupported value');
    }
    return s;
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

/** The exact string that is signed / verified for a dataset document. */
export function signingPayload(doc: Record<string, unknown>): string {
  const { signature: _ignored, ...rest } = doc;
  return canonicalJson(rest);
}

/** UTF-8 encode without relying on TextEncoder (old Hermes). */
export function utf8Bytes(s: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let code = s.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    } else if (code < 0x10000) {
      out.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 63),
        0x80 | (code & 63)
      );
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 63),
        0x80 | ((code >> 6) & 63),
        0x80 | (code & 63)
      );
    }
  }
  return Uint8Array.from(out);
}
