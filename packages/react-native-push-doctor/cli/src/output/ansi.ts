/** Minimal ANSI styling (zero deps). Honours --color/--no-color, NO_COLOR, FORCE_COLOR, TTY and TERM=dumb. */
export interface Style {
  enabled: boolean;
  unicode: boolean;
  bold(s: string): string;
  dim(s: string): string;
  red(s: string): string;
  yellow(s: string): string;
  blue(s: string): string;
  green(s: string): string;
  cyan(s: string): string;
  magenta(s: string): string;
  gray(s: string): string;
  underline(s: string): string;
}

const wrap = (on: boolean, open: number, close: number) => (s: string) =>
  on ? `\u001b[${open}m${s}\u001b[${close}m` : s;

export function createStyle(enabled: boolean, unicode = true): Style {
  return {
    enabled,
    unicode,
    bold: wrap(enabled, 1, 22),
    dim: wrap(enabled, 2, 22),
    red: wrap(enabled, 31, 39),
    yellow: wrap(enabled, 33, 39),
    blue: wrap(enabled, 34, 39),
    green: wrap(enabled, 32, 39),
    cyan: wrap(enabled, 36, 39),
    magenta: wrap(enabled, 35, 39),
    gray: wrap(enabled, 90, 39),
    underline: wrap(enabled, 4, 24),
  };
}

export function detectColor(
  flag: boolean | undefined,
  stream: { isTTY?: boolean },
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (flag !== undefined) return flag;
  if ('NO_COLOR' in env && env.NO_COLOR !== '') return false;
  if (env.FORCE_COLOR !== undefined)
    return env.FORCE_COLOR !== '0' && env.FORCE_COLOR !== 'false';
  if (env.TERM === 'dumb') return false;
  return !!stream.isTTY;
}

export function detectUnicode(
  env: NodeJS.ProcessEnv = process.env,
  platform = process.platform
): boolean {
  if (env.TERM === 'dumb') return false;
  if (platform !== 'win32') return true;
  return !!(env.WT_SESSION || env.TERM_PROGRAM === 'vscode' || env.ConEmuTask);
}

// eslint-disable-next-line no-control-regex
export const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');

/** Word-wrap to `width`, prefixing continuation lines with `indent`. */
export function wrapText(text: string, width: number, indent: string): string {
  const max = Math.max(30, width - indent.length);
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/ +/)) {
      if (line && stripAnsi(line).length + 1 + stripAnsi(word).length > max) {
        out.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out.join(`\n${indent}`);
}
