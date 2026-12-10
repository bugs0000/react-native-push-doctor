import type { ItemSource } from '../contract';
import { SRC } from '../sources';

/** Hosts of the official docs an item may link to. */
const ALLOWED_HOSTS = [
  'developer.android.com',
  'developer.apple.com',
  'developers.google.com',
  'firebase.google.com',
  'dontkillmyapp.com',
  'github.com',
];

const KINDS = ['api', 'heuristic', 'userAttested', 'probe', 'dataset'] as const;

// Typecheck fails here when ItemSource['kind'] gains or loses a value
// that KINDS does not list.
type Kind = NonNullable<ItemSource['kind']>;
type KindsMatch = [
  Exclude<Kind, (typeof KINDS)[number]>,
  Exclude<(typeof KINDS)[number], Kind>,
];
const kindsMatchContract: KindsMatch extends [never, never] ? true : false =
  true;

/** Everything wrong with one source entry (empty when it is well formed). */
function problems(source: ItemSource): string[] {
  const out: string[] = [];
  if (typeof source.api !== 'string' || source.api.trim() === '') {
    out.push('api must be a non-empty string');
  }
  let url: URL | undefined;
  try {
    url = new URL(source.url);
  } catch {
    out.push(`url does not parse: ${String(source.url)}`);
  }
  if (url) {
    if (url.protocol !== 'https:') {
      out.push(`url must use https: (got ${url.protocol})`);
    }
    if (!ALLOWED_HOSTS.includes(url.hostname)) {
      out.push(`url host not in allow-list: ${url.hostname}`);
    }
  }
  if (!(KINDS as readonly unknown[]).includes(source.kind)) {
    out.push(
      `kind must be one of ${KINDS.join(' | ')} (got ${String(source.kind)})`
    );
  }
  return out;
}

describe('SRC primary-doc sources', () => {
  const entries = Object.entries(SRC) as Array<[string, ItemSource]>;

  it('has entries', () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  it('compiles the KINDS-vs-ItemSource check (enforced by npm run typecheck)', () => {
    // Always true at runtime: the real check is the type of kindsMatchContract
    // above, which fails `npm run typecheck` when the lists drift apart.
    expect(kindsMatchContract).toBe(true);
  });

  it.each(entries)('SRC.%s is a valid official-docs link', (key, source) => {
    // The key sits next to the problems so a failure names the bad entry.
    expect({ key, problems: problems(source) }).toEqual({ key, problems: [] });
  });

  describe('the check itself', () => {
    const good: ItemSource = {
      api: 'PowerManager.isPowerSaveMode',
      url: 'https://developer.android.com/reference/android/os/PowerManager#isPowerSaveMode()',
      kind: 'api',
    };

    it('accepts a well-formed entry', () => {
      expect(problems(good)).toEqual([]);
    });

    it.each<[string, Partial<ItemSource>, string]>([
      ['an empty api', { api: '' }, 'api must be a non-empty string'],
      ['a blank api', { api: '   ' }, 'api must be a non-empty string'],
      [
        'a typo in the scheme',
        { url: 'htps://developer.android.com/x' },
        'url must use https:',
      ],
      [
        'a relative url',
        { url: '/reference/android/os/PowerManager' },
        'url does not parse',
      ],
      [
        'plain http',
        { url: 'http://developer.android.com/x' },
        'url must use https:',
      ],
      [
        'an unknown host',
        { url: 'https://example.com/docs' },
        'url host not in allow-list',
      ],
      [
        'a look-alike host',
        { url: 'https://developer.android.com.example.com/x' },
        'url host not in allow-list',
      ],
      ['a missing kind', { kind: undefined }, 'kind must be one of'],
      [
        'an unknown kind',
        { kind: 'guess' as ItemSource['kind'] },
        'kind must be one of',
      ],
    ])('rejects %s', (_label, change, message) => {
      const found = problems({ ...good, ...change });
      expect(found).toEqual(
        expect.arrayContaining([expect.stringContaining(message)])
      );
    });
  });
});
