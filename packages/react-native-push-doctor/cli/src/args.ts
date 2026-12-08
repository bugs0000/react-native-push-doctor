/** Tiny argv parser (zero deps): --flag, --no-flag, --key value, --key=value, repeatable keys, -x short aliases. */
export interface OptionSpec {
  type: 'boolean' | 'string';
  multiple?: boolean;
  short?: string;
}

export interface Parsed {
  positionals: string[];
  values: Record<string, string | boolean | string[] | undefined>;
}

export class UsageError extends Error {}

export function parseArgs(
  argv: string[],
  spec: Record<string, OptionSpec>
): Parsed {
  const values: Parsed['values'] = {};
  const positionals: string[] = [];
  const shortMap = new Map(
    Object.entries(spec)
      .filter(([, s]) => s.short)
      .map(([k, s]) => [s.short!, k])
  );
  const set = (name: string, v: string | boolean) => {
    const s = spec[name]!;
    if (s.multiple) {
      const list = (values[name] as string[] | undefined) ?? [];
      list.push(
        ...String(v)
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      );
      values[name] = list;
    } else values[name] = v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      let name = eq === -1 ? a.slice(2) : a.slice(2, eq);
      const inline = eq === -1 ? undefined : a.slice(eq + 1);
      if (
        !spec[name] &&
        name.startsWith('no-') &&
        spec[name.slice(3)]?.type === 'boolean'
      ) {
        values[name.slice(3)] = false;
        continue;
      }
      const s = spec[name];
      if (!s) throw new UsageError(`Unknown option --${name}`);
      if (s.type === 'boolean') {
        if (inline !== undefined)
          values[name] = !['false', '0', 'no'].includes(inline);
        else values[name] = true;
        continue;
      }
      let v = inline;
      if (v === undefined) {
        v = argv[++i];
        if (v === undefined || (v.startsWith('-') && v !== '-'))
          throw new UsageError(`Option --${name} needs a value`);
      }
      set(name, v);
      name = '';
      continue;
    }
    if (a.startsWith('-') && a.length > 1 && a !== '-') {
      for (const ch of a.slice(1)) {
        const name = shortMap.get(ch);
        if (!name) throw new UsageError(`Unknown option -${ch}`);
        if (spec[name]!.type === 'boolean') values[name] = true;
        else {
          const v = argv[++i];
          if (v === undefined)
            throw new UsageError(`Option -${ch} needs a value`);
          set(name, v);
        }
      }
      continue;
    }
    positionals.push(a);
  }
  return { positionals, values };
}
