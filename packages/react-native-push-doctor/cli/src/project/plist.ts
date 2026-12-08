/** XML property list reader (Info.plist, *.entitlements). Binary plists are reported as unsupported. */
import { parseXml, type XmlElement } from './xml';

export type PlistValue =
  | string
  | number
  | boolean
  | Date
  | PlistValue[]
  | { [key: string]: PlistValue };

export class PlistError extends Error {}

export function parsePlist(src: string): PlistValue {
  if (src.startsWith('bplist')) {
    throw new PlistError(
      'Binary plist is not supported; convert with `plutil -convert xml1`.'
    );
  }
  const root = parseXml(src);
  if (root.name !== 'plist')
    throw new PlistError(`Expected <plist>, got <${root.name}>`);
  const first = root.children[0];
  if (!first) return {};
  return toValue(first);
}

function toValue(el: XmlElement): PlistValue {
  switch (el.name) {
    case 'dict': {
      const out: Record<string, PlistValue> = {};
      for (let k = 0; k < el.children.length; k += 2) {
        const keyEl = el.children[k]!;
        const valEl = el.children[k + 1];
        if (keyEl.name !== 'key' || !valEl) {
          throw new PlistError(`Malformed <dict> near line ${keyEl.line}`);
        }
        out[keyEl.text.trim()] = toValue(valEl);
      }
      return out;
    }
    case 'array':
      return el.children.map(toValue);
    case 'string':
      return el.text;
    case 'integer':
      return parseInt(el.text.trim(), 10);
    case 'real':
      return parseFloat(el.text.trim());
    case 'true':
      return true;
    case 'false':
      return false;
    case 'date':
      return new Date(el.text.trim());
    case 'data':
      return el.text.replace(/\s+/g, '');
    default:
      throw new PlistError(
        `Unknown plist element <${el.name}> at line ${el.line}`
      );
  }
}

/** Line of `<key>name</key>` in the raw source, for SARIF locations. */
export function plistKeyLine(src: string, key: string): number | undefined {
  const idx = src.indexOf(`<key>${key}</key>`);
  if (idx === -1) return undefined;
  let line = 1;
  for (let k = 0; k < idx; k++) if (src.charCodeAt(k) === 10) line++;
  return line;
}
