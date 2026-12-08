/**
 * JSON.parse plus a JSON-pointer -> line/column map, so payload findings can
 * point at the exact key (SARIF regions, editor jump-to-line).
 */
export interface JsonPositions {
  value: unknown;
  positions: Map<string, { line: number; column: number }>;
}

export function parseJsonWithPositions(text: string): JsonPositions {
  const value = JSON.parse(text) as unknown; // authoritative parse + error messages
  const positions = new Map<string, { line: number; column: number }>();
  let i = 0;
  let line = 1;
  let col = 1;
  const n = text.length;
  const adv = () => {
    if (text.charCodeAt(i) === 10) {
      line++;
      col = 1;
    } else col++;
    i++;
  };
  const ws = () => {
    while (i < n && /\s/.test(text[i]!)) adv();
  };
  const str = (): string => {
    let out = '';
    adv(); // opening quote
    while (i < n && text[i] !== '"') {
      if (text[i] === '\\') {
        out += text[i]! + text[i + 1]!;
        adv();
        adv();
      } else {
        out += text[i];
        adv();
      }
    }
    adv();
    try {
      return JSON.parse(`"${out}"`) as string;
    } catch {
      return out;
    }
  };
  const esc = (k: string) => k.replace(/~/g, '~0').replace(/\//g, '~1');
  const val = (ptr: string) => {
    ws();
    positions.set(ptr, { line, column: col });
    const c = text[i];
    if (c === '{') {
      adv();
      ws();
      if (text[i] === '}') return adv();
      for (;;) {
        ws();
        const keyLine = line;
        const keyCol = col;
        const k = str();
        ws();
        adv(); // :
        const child = `${ptr}/${esc(k)}`;
        val(child);
        positions.set(child, { line: keyLine, column: keyCol }); // point at the key, not the value
        ws();
        if (text[i] === ',') {
          adv();
          continue;
        }
        adv(); // }
        return;
      }
    } else if (c === '[') {
      adv();
      ws();
      if (text[i] === ']') return adv();
      for (let idx = 0; ; idx++) {
        val(`${ptr}/${idx}`);
        ws();
        if (text[i] === ',') {
          adv();
          continue;
        }
        adv();
        return;
      }
    } else if (c === '"') {
      str();
    } else {
      while (i < n && /[^,\]}\s]/.test(text[i]!)) adv();
    }
  };
  val('');
  return { value, positions };
}
