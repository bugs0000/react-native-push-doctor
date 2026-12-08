const core = require('../../scripts/verify-core.cjs');

describe('device-shell quoting', () => {
  it('leaves safe tokens alone and quotes the rest', () => {
    expect(
      core.shQuote(
        'com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity'
      )
    ).toBe(
      'com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity'
    );
    expect(
      core.shQuote('com.android.settings/.Settings$AppOpsDetailsActivity')
    ).toBe("'com.android.settings/.Settings$AppOpsDetailsActivity'");
    expect(core.shQuote("it's")).toBe("'it'\\''s'");
    expect(core.shQuote('')).toBe("''");
    expect(core.shQuote('a b;rm -rf /')).toBe("'a b;rm -rf /'");
  });
});

describe('am argument building', () => {
  it('component + extras + placeholders', () => {
    const r = core.amStartArgv(
      {
        component: {
          package: 'com.miui.powerkeeper',
          class: 'com.miui.powerkeeper.ui.HiddenAppsConfigActivity',
        },
        extras: [
          { key: 'package_name', type: 'string', value: '{package}' },
          { key: 'x', type: 'boolean', value: true },
          { key: 'n', type: 'int', value: 3 },
        ],
      },
      'com.example'
    );
    expect(r.argv).toEqual([
      'am',
      'start',
      '-W',
      '--es',
      'package_name',
      'com.example',
      '--ez',
      'x',
      'true',
      '--ei',
      'n',
      '3',
      '-n',
      'com.miui.powerkeeper/com.miui.powerkeeper.ui.HiddenAppsConfigActivity',
    ]);
  });
  it('action, category, data', () => {
    const r = core.amStartArgv(
      {
        action: 'android.settings.APPLICATION_DETAILS_SETTINGS',
        categories: ['android.intent.category.DEFAULT'],
        data: 'package:{package}',
      },
      'com.x'
    );
    expect(r.argv).toEqual([
      'am',
      'start',
      '-W',
      '-a',
      'android.settings.APPLICATION_DETAILS_SETTINGS',
      '-c',
      'android.intent.category.DEFAULT',
      '-d',
      'package:com.x',
    ]);
  });
  it('arrays use --esa / --esal', () => {
    expect(
      core.amStartArgv(
        {
          action: 'a',
          extras: [
            { key: 'k', type: 'string-array', value: ['{package}', 'b'] },
          ],
        },
        'p'
      ).argv
    ).toContain('p,b');
    expect(
      core.amStartArgv(
        {
          action: 'a',
          extras: [{ key: 'k', type: 'string-array-list', value: ['x'] }],
        },
        'p'
      ).argv
    ).toContain('--esal');
  });
  it('bundle extras are skipped with a reason', () => {
    const r = core.amStartArgv(
      { action: 'a', extras: [{ key: 'b', type: 'bundle', value: [] }] },
      'p'
    );
    expect(r.argv).toBeUndefined();
    expect(r.skip).toMatch(/bundle/);
  });
  it('launchPackage resolves through the launcher activity', () => {
    expect(
      core.resolveArgv({ launchPackage: 'com.iqoo.secure' }, 'p').argv
    ).toEqual([
      'cmd',
      'package',
      'resolve-activity',
      '--brief',
      '-a',
      'android.intent.action.MAIN',
      '-c',
      'android.intent.category.LAUNCHER',
      'com.iqoo.secure',
    ]);
  });
});

describe('output parsers', () => {
  it('am start: launched', () => {
    const out =
      'Starting: Intent { cmp=com.a/.B }\nStatus: ok\nLaunchState: COLD\nActivity: com.a/.B\nTotalTime: 300\nComplete\n';
    expect(core.parseAmStart(out)).toEqual({
      outcome: 'launched',
      detail: 'com.a/.B',
    });
  });
  it('am start: SecurityException', () => {
    const out =
      "Starting: Intent { cmp=com.oplus.battery/... }\nException occurred while executing 'start':\njava.lang.SecurityException: Permission Denial: starting Intent { ... } requires oplus.permission.OPLUS_COMPONENT_SAFE\n";
    expect(core.parseAmStart(out).outcome).toBe('security-exception');
  });
  it('am start: not found', () => {
    const out =
      'Starting: Intent { cmp=com.x/.Y }\nError type 3\nError: Activity class {com.x/com.x.Y} does not exist.\n';
    expect(core.parseAmStart(out)).toMatchObject({ outcome: 'not-found' });
    expect(
      core.parseAmStart(
        'Error: Activity not started, unable to resolve Intent { act=foo }'
      ).outcome
    ).toBe('not-found');
  });
  it('focus from dumpsys window', () => {
    const out =
      '  mCurrentFocus=Window{9f3c2a1 u0 com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity}\n  mFocusedApp=ActivityRecord{...}';
    expect(core.parseFocus(out)).toBe(
      'com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity'
    );
    expect(core.expandFocus('com.a/.B')).toBe('com.a/com.a.B');
    expect(core.parseFocus('nothing here')).toBeNull();
  });
  it('getprop', () => {
    expect(
      core.parseGetprop(
        '[ro.product.brand]: [Redmi]\n[ro.mi.os.version.name]: [OS2.0]\n'
      )
    ).toEqual({
      'ro.product.brand': 'Redmi',
      'ro.mi.os.version.name': 'OS2.0',
    });
  });
  it('resolve-activity --brief', () => {
    expect(
      core.parseResolve(
        'priority=0 preferredOrder=0 match=0x108000 specificIndex=-1 isDefault=false\ncom.a/com.a.Main\n'
      )
    ).toBe('com.a/com.a.Main');
    expect(core.parseResolve('No activity found\n')).toBeNull();
  });
});

describe('classification into verified[] results', () => {
  const comp = { component: { package: 'com.a', class: 'com.a.B' } };
  it('opened when the target package has focus', () => {
    expect(core.classify(comp, { outcome: 'launched' }, 'com.a/com.a.B')).toBe(
      'opened'
    );
  });
  it('inconclusive when another package has focus', () => {
    expect(
      core.classify(comp, { outcome: 'launched' }, 'com.other/.X')
    ).toBeNull();
  });
  it('failed for SecurityException / not found', () => {
    expect(core.classify(comp, { outcome: 'security-exception' }, null)).toBe(
      'failed'
    );
    expect(core.classify(comp, { outcome: 'not-found' }, null)).toBe('failed');
  });
  it('action intents: any non-launcher focus counts, launcher does not', () => {
    expect(
      core.classify(
        { action: 'x' },
        { outcome: 'launched' },
        'com.android.settings/.SubSettings',
        ['com.miui.home']
      )
    ).toBe('opened');
    expect(
      core.classify(
        { action: 'x' },
        { outcome: 'launched' },
        'com.miui.home/.launcher.Launcher',
        ['com.miui.home']
      )
    ).toBeNull();
  });
  it('records are schema-shaped and carry the shell-uid caveat', () => {
    const r = core.toVerification({
      device: 'Redmi Note 13',
      model: '23090RA98G',
      rom: 'hyperos',
      romVersion: '1.0',
      sdk: 34,
      date: '2026-12-08',
      by: 'tester',
      result: 'opened',
    });
    expect(r).toMatchObject({
      device: 'Redmi Note 13',
      rom: 'hyperos',
      sdk: 34,
      result: 'opened',
    });
    expect(r.note).toMatch(/shell uid/);
  });
  it('mergeVerified de-duplicates', () => {
    const rec = {
      device: 'd',
      date: '2026-12-08',
      by: 'b',
      result: 'opened',
      romVersion: '1',
    };
    const a = core.mergeVerified({ records: {} }, { x: [rec] });
    const b = core.mergeVerified(a, { x: [rec, { ...rec, by: 'c' }] });
    expect(b.records.x).toHaveLength(2);
  });
  it('deny list: empty by default, globs from --deny-package and PUSH_DOCTOR_VERIFY_DENY', () => {
    expect(core.isForbiddenPackage('com.example.other')).toBe(false);
    const deny = core.denyList(['com.example.oth*'], ' org.x.?pp , ');
    expect(deny).toEqual(['com.example.oth*', 'org.x.?pp']);
    expect(core.isForbiddenPackage('com.example.other', deny)).toBe(true);
    expect(core.isForbiddenPackage('COM.EXAMPLE.OTHER.debug', deny)).toBe(true);
    expect(core.isForbiddenPackage('org.x.app', deny)).toBe(true);
    expect(core.isForbiddenPackage('com.example.app', deny)).toBe(false);
    // dots are literal, not "any character"
    expect(core.isForbiddenPackage('comXexampleXother', deny)).toBe(false);
  });
  it('never acts on an app package other than --package', () => {
    expect(
      core.amStartArgv(
        { action: 'a', data: 'package:com.example.other' },
        'com.example.app'
      )
    ).toMatchObject({ skip: expect.stringMatching(/com\.example\.other/) });
    expect(
      core.amStartArgv(
        {
          action: 'a',
          extras: [
            { type: 'string', key: 'package_name', value: 'com.example.other' },
          ],
        },
        'com.example.app'
      ).skip
    ).toMatch(/only --package com\.example\.app/);
    expect(
      core.amStartArgv(
        { action: 'a', data: 'package:{package}' },
        'com.example.app'
      ).argv
    ).toContain('package:com.example.app');
  });
});
