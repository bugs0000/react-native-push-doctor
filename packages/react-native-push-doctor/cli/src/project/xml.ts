/**
 * Tiny dependency-free XML parser for AndroidManifest.xml, plist and
 * entitlements files. It keeps line/column of every start tag (SARIF regions
 * need them) and is forgiving: malformed input throws XmlError with a position.
 */

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  /** Concatenated direct text (entities decoded, CDATA included). */
  text: string;
  line: number;
  column: number;
  /** Offset of '<' of the start tag and offset after the end of the element. */
  start: number;
  end: number;
}

export class XmlError extends Error {
  constructor(
    message: string,
    public line: number,
    public column: number
  ) {
    super(`${message} (line ${line}, column ${column})`);
    this.name = 'XmlError';
  }
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function decodeEntities(s: string): string {
  if (s.indexOf('&') === -1) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const code =
        e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

export function parseXml(src: string): XmlElement {
  // Strip a BOM; keep offsets consistent by replacing with a space.
  if (src.charCodeAt(0) === 0xfeff) src = ' ' + src.slice(1);
  let i = 0;
  let line = 1;
  let lineStart = 0;
  const n = src.length;

  const advanceTo = (to: number) => {
    for (let k = i; k < to; k++) {
      if (src.charCodeAt(k) === 10) {
        line++;
        lineStart = k + 1;
      }
    }
    i = to;
  };
  const fail = (msg: string): never => {
    throw new XmlError(msg, line, i - lineStart + 1);
  };

  const root: XmlElement = {
    name: '#document',
    attrs: {},
    children: [],
    text: '',
    line: 1,
    column: 1,
    start: 0,
    end: n,
  };
  const stack: XmlElement[] = [root];

  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt === -1) {
      const top = stack[stack.length - 1]!;
      if (stack.length > 1) top.text += decodeEntities(src.slice(i));
      advanceTo(n);
      break;
    }
    if (lt > i) {
      const top = stack[stack.length - 1]!;
      if (stack.length > 1) top.text += decodeEntities(src.slice(i, lt));
      advanceTo(lt);
    }
    if (src.startsWith('<!--', i)) {
      const endC = src.indexOf('-->', i + 4);
      if (endC === -1) fail('Unterminated comment');
      advanceTo(endC + 3);
      continue;
    }
    if (src.startsWith('<![CDATA[', i)) {
      const endC = src.indexOf(']]>', i + 9);
      if (endC === -1) fail('Unterminated CDATA');
      stack[stack.length - 1]!.text += src.slice(i + 9, endC);
      advanceTo(endC + 3);
      continue;
    }
    if (src.startsWith('<?', i)) {
      const endP = src.indexOf('?>', i + 2);
      if (endP === -1) fail('Unterminated processing instruction');
      advanceTo(endP + 2);
      continue;
    }
    if (src.startsWith('<!', i)) {
      // DOCTYPE (possibly with an internal subset in [...]).
      let k = i + 2;
      let depth = 0;
      while (k < n) {
        const c = src[k];
        if (c === '[') depth++;
        else if (c === ']') depth--;
        else if (c === '>' && depth <= 0) break;
        k++;
      }
      if (k >= n) fail('Unterminated declaration');
      advanceTo(k + 1);
      continue;
    }
    if (src[i + 1] === '/') {
      const gt = src.indexOf('>', i);
      if (gt === -1) fail('Unterminated end tag');
      const name = src.slice(i + 2, gt).trim();
      const top = stack[stack.length - 1]!;
      if (stack.length === 1 || top.name !== name) {
        fail(
          `Unexpected </${name}>${stack.length > 1 ? `, expected </${top.name}>` : ''}`
        );
      }
      top.end = gt + 1;
      stack.pop();
      advanceTo(gt + 1);
      continue;
    }
    // Start tag.
    const startLine = line;
    const startCol = i - lineStart + 1;
    const tagStart = i;
    let k = i + 1;
    while (k < n && !/[\s/>]/.test(src[k]!)) k++;
    const name = src.slice(i + 1, k);
    if (!name) fail('Empty tag name');
    const attrs: Record<string, string> = {};
    let selfClose = false;
    for (;;) {
      while (k < n && /\s/.test(src[k]!)) k++;
      if (k >= n) {
        advanceTo(k);
        fail(`Unterminated start tag <${name}>`);
      }
      if (src[k] === '>') {
        k++;
        break;
      }
      if (src[k] === '/' && src[k + 1] === '>') {
        selfClose = true;
        k += 2;
        break;
      }
      const aStart = k;
      while (k < n && !/[\s=/>]/.test(src[k]!)) k++;
      const aName = src.slice(aStart, k);
      while (k < n && /\s/.test(src[k]!)) k++;
      if (src[k] !== '=') {
        // Attribute without value (not valid XML, tolerate as "").
        if (!aName) {
          advanceTo(k);
          fail('Invalid attribute');
        }
        attrs[aName] = '';
        continue;
      }
      k++;
      while (k < n && /\s/.test(src[k]!)) k++;
      const q = src[k];
      if (q !== '"' && q !== "'") {
        advanceTo(k);
        fail(`Attribute ${aName} value must be quoted`);
      }
      const vEnd = src.indexOf(q!, k + 1);
      if (vEnd === -1) {
        advanceTo(k);
        fail('Unterminated attribute value');
      }
      attrs[aName] = decodeEntities(src.slice(k + 1, vEnd));
      k = vEnd + 1;
    }
    const el: XmlElement = {
      name,
      attrs,
      children: [],
      text: '',
      line: startLine,
      column: startCol,
      start: tagStart,
      end: k,
    };
    stack[stack.length - 1]!.children.push(el);
    if (!selfClose) stack.push(el);
    advanceTo(k);
  }
  if (stack.length > 1) {
    fail(`Unclosed <${stack[stack.length - 1]!.name}>`);
  }
  const top = root.children[0];
  if (!top) fail('No root element');
  return top!;
}

export function childrenNamed(el: XmlElement, name: string): XmlElement[] {
  return el.children.filter((c) => c.name === name);
}
