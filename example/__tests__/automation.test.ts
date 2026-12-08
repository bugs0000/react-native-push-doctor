import { decode } from '../scripts/pd-protocol';
import {
  diagnoseOptions,
  handleAutomationUrl,
  makeEmitter,
  parseAutomationUrl,
  runCommand,
} from '../src/automation';
import { CUSTOM_PROFILE, DEFAULT_CHANNELS } from '../src/config';

test('parses only automation links', () => {
  expect(parseAutomationUrl('https://example.com/auto?cmd=x')).toBeNull();
  expect(parseAutomationUrl(null)).toBeNull();
  expect(parseAutomationUrl('pushdoctor-example://auto')).toEqual({});
  expect(
    parseAutomationUrl(
      'pushdoctor-example://auto?cmd=fix&item=android.channel.blocked%23messages&recheckMs=5000&x'
    )
  ).toEqual({
    cmd: 'fix',
    item: 'android.channel.blocked#messages',
    recheckMs: '5000',
    x: '',
  });
});

test('diagnose options from link parameters', () => {
  const o = diagnoseOptions({
    profile: 'custom',
    channels: 'messages:alerts,promo',
    include: 'android.*',
    healthy: '0',
    exact: '1',
  });
  expect(o.profile).toBe(CUSTOM_PROFILE);
  expect(o.channels).toEqual([
    { id: 'messages', role: 'alerts' },
    { id: 'promo' },
  ]);
  expect(o.include).toEqual(['android.*']);
  expect(o.includeHealthy).toBe(false);
  expect(o.usesExactAlarms).toBe(true);
  expect(o.probes).toHaveLength(1);
  const d = diagnoseOptions({ probes: 'none', profile: 'nonsense' });
  expect(d.profile).toBe('chat');
  expect(d.channels).toBe(DEFAULT_CHANNELS);
  expect(d.probes).toEqual([]);
});

function capture() {
  const lines: string[] = [];
  return { lines, emit: makeEmitter('t1', (l) => lines.push(l)) };
}

test('env + diagnose run headless (no native module in jest) and emit full payloads', async () => {
  const c = capture();
  await runCommand({ cmd: 'env' }, c.emit);
  await runCommand({ cmd: 'diagnose', profile: 'calling' }, c.emit);
  const out = decode(c.lines);
  expect(out.map((m) => m.kind)).toEqual(['env', 'report']);
  expect(out[0]!.payload).toMatchObject({
    platform: 'ios',
    libraryVersion: expect.any(String),
    datasetVersion: expect.any(String),
  });
  const report = out[1]!.payload as {
    schemaVersion: number;
    items: {
      id: string;
      status: string;
      fix?: { unavailableReason?: string };
    }[];
  };
  expect(report.schemaVersion).toBe(1);
  // No native module in jest: one honest "cannot check" item, never a fake score.
  expect(report.items).toEqual([
    expect.objectContaining({
      id: 'device.info',
      status: 'unknown',
      fix: expect.objectContaining({ unavailableReason: 'native-unavailable' }),
    }),
  ]);
});

test('bad commands become an error + done line through the queue', async () => {
  const lines: string[] = [];
  expect(
    handleAutomationUrl('pushdoctor-example://auto?cmd=nope&run=q1', (l) =>
      lines.push(l)
    )
  ).toBe(true);
  expect(
    handleAutomationUrl('pushdoctor-example://auto?cmd=fix&run=q2', (l) =>
      lines.push(l)
    )
  ).toBe(true);
  expect(handleAutomationUrl('myapp://other', (l) => lines.push(l))).toBe(
    false
  );
  await new Promise<void>((r) => setTimeout(r, 50));
  const out = decode(lines);
  expect(out.filter((m) => m.run === 'q1').map((m) => m.kind)).toEqual([
    'ack',
    'error',
    'done',
  ]);
  expect(
    out.find((m) => m.run === 'q2' && m.kind === 'error')!.payload
  ).toMatchObject({ message: expect.stringContaining('item=') });
  expect(
    out.find((m) => m.run === 'q2' && m.kind === 'done')!.payload
  ).toMatchObject({ ok: false });
});
