import { decode, encode, parseLine, PREFIX } from '../scripts/pd-protocol';

const big = {
  title: 'Notifications · “quoted” — ünïcödé 🚀',
  items: Array.from({ length: 400 }, (_, i) => ({
    id: `item.${i}`,
    detail: 'x"\\\n'.repeat(5),
  })),
};

test('small payload is one ASCII line under the logcat limit', () => {
  const lines = encode({ run: 'r1', seq: 0, kind: 'env', payload: { a: 1 } });
  expect(lines).toHaveLength(1);
  expect(lines[0]!.startsWith(PREFIX)).toBe(true);
  expect(parseLine(lines[0]!)).toMatchObject({
    run: 'r1',
    i: 1,
    n: 1,
    kind: 'env',
  });
});

test('big payload round-trips through chunks; every line is ASCII and < 4000 bytes', () => {
  const lines = encode({ run: 'r2', seq: 3, kind: 'report', payload: big });
  expect(lines.length).toBeGreaterThan(5);
  for (const l of lines) {
    // printable ASCII only, so the char count is the byte count
    expect(/^[ -~]*$/.test(l)).toBe(true);
    expect(l.length).toBeLessThan(4000);
  }
  // logcat noise, other runs and shuffled order are ignored / handled
  const noisy = [
    'I ReactNativeJS: hello',
    ...encode({ run: 'other', seq: 0, kind: 'x', payload: 1 }),
    ...lines
      .map((l) => `12-08 01:02:03.456  123  456 I ReactNativeJS: ${l}`)
      .reverse(),
  ];
  const out = decode(noisy, { run: 'r2' });
  expect(out).toHaveLength(1);
  expect(out[0]).toMatchObject({
    run: 'r2',
    seq: 3,
    kind: 'report',
    complete: true,
  });
  expect(out[0]!.payload).toEqual(big);
});

test('a missing chunk is reported as incomplete, not as wrong data', () => {
  const lines = encode({ run: 'r3', seq: 0, kind: 'report', payload: big });
  const out = decode(lines.slice(1));
  expect(out[0]).toMatchObject({ complete: false, payload: null });
});

test('undefined payload encodes as null', () => {
  const out = decode(
    encode({ run: 'r4', seq: 0, kind: 'ok', payload: undefined })
  );
  expect(out[0]!.payload).toBeNull();
});
