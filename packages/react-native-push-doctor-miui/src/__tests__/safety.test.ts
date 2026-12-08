/**
 * Static guards for the hidden-API policy (no process-wide hidden-API exemption).
 * These read the shipped sources, so a future edit cannot silently add a process-wide exemption.
 */
import * as fs from 'fs';
import * as path from 'path';

const pkgRoot = path.resolve(__dirname, '../..');

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const mainSources = walk(path.join(pkgRoot, 'android/src/main')).filter((f) =>
  /\.(kt|java|xml)$/.test(f)
);
const jsSources = walk(path.join(pkgRoot, 'src')).filter(
  (f) => /\.ts$/.test(f) && !f.includes('__tests__')
);

describe('hidden-API safety', () => {
  it('has sources to check', () => {
    expect(mainSources.length).toBeGreaterThan(3);
  });

  it('never calls add/set/clearHiddenApiExemptions (directly or by reflective name)', () => {
    for (const f of [...mainSources, ...jsSources]) {
      const src = fs.readFileSync(f, 'utf8');
      expect({
        f,
        hit: /(add|set|clear)HiddenApiExemptions\s*\(/.test(src),
      }).toEqual({ f, hit: false });
      expect({
        f,
        hit: /"(add|set|clear)HiddenApiExemptions"/.test(src),
      }).toEqual({ f, hit: false });
      expect({
        f,
        hit: /VMRuntime|setHiddenApiExemptions|hidden_api_policy/.test(
          src.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
        ),
      }).toEqual({ f, hit: false });
    }
  });

  it('does not ship HiddenApiBypass as a dependency', () => {
    const gradle = fs.readFileSync(
      path.join(pkgRoot, 'android/build.gradle'),
      'utf8'
    );
    const code = gradle
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
    expect(code).not.toMatch(/hiddenapibypass/i);
  });

  it('declares no permissions in the library manifest', () => {
    const manifest = fs.readFileSync(
      path.join(pkgRoot, 'android/src/main/AndroidManifest.xml'),
      'utf8'
    );
    expect(manifest).not.toMatch(/<uses-permission/);
  });

  it('JS uses TurboModuleRegistry.get, never getEnforcing', () => {
    const spec = fs.readFileSync(
      path.join(pkgRoot, 'src/native/NativePushDoctorMiui.ts'),
      'utf8'
    );
    expect(spec).toMatch(/TurboModuleRegistry\.get</);
    expect(spec).not.toMatch(/getEnforcing\s*</);
  });

  it('the scoped bypass rung uses only the per-method lookup', () => {
    const probe = fs.readFileSync(
      path.join(
        pkgRoot,
        'android/src/main/java/com/pushdoctor/miui/core/AutostartProbe.kt'
      ),
      'utf8'
    );
    expect(probe).toMatch(/getMethod\("getDeclaredMethod"/);
    expect(probe).toMatch(/allowHiddenApiBypass: Boolean = false/);
  });

  it('never imports react-native-push-doctor or android-oem-settings at runtime (type-only)', () => {
    for (const f of jsSources) {
      const src = fs.readFileSync(f, 'utf8');
      const runtime = src
        .split('\n')
        .filter(
          (l) =>
            /from '(react-native-push-doctor|android-oem-settings)/.test(l) ||
            /require\('(react-native-push-doctor|android-oem-settings)/.test(l)
        );
      for (const l of runtime)
        expect({
          f,
          l,
          typeOnly: /^\s*(\}|import type|export type)/.test(l),
        }).toEqual({ f, l, typeOnly: true });
    }
    // multi-line `import type {` / `export type {` blocks end with "} from '...'": check the opener
    const contract = fs.readFileSync(
      path.join(pkgRoot, 'src/contract.ts'),
      'utf8'
    );
    expect(contract).toMatch(
      /export type \{[\s\S]*\} from 'react-native-push-doctor\/contract'/
    );
    expect(contract).not.toMatch(/^export \{/m);
  });

  it('Kotlin rung wire names == JS method names', () => {
    const kt = fs.readFileSync(
      path.join(
        pkgRoot,
        'android/src/main/java/com/pushdoctor/miui/core/AutostartProbe.kt'
      ),
      'utf8'
    );
    const block = kt.slice(
      kt.indexOf('enum class Rung'),
      kt.indexOf('data class Attempt')
    );
    const wires = [...block.matchAll(/\("([A-Za-z]+)"\)/g)].map((m) => m[1]);
    const api = fs.readFileSync(path.join(pkgRoot, 'src/api.ts'), 'utf8');
    const js = api.slice(
      api.indexOf('DEFAULT_AUTOSTART_METHODS'),
      api.indexOf('];', api.indexOf('DEFAULT_AUTOSTART_METHODS'))
    );
    expect([...js.matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1])).toEqual(wires);
  });

  it('every codegen spec method is overridden by the Kotlin module', () => {
    const spec = fs.readFileSync(
      path.join(pkgRoot, 'src/native/NativePushDoctorMiui.ts'),
      'utf8'
    );
    const methods = [...spec.matchAll(/^\s{2}(\w+)\(/gm)].map((m) => m[1]);
    expect(methods).toEqual([
      'getRomInfo',
      'getAutostartState',
      'getBatterySaverState',
      'openSettings',
    ]);
    const mod = fs.readFileSync(
      path.join(
        pkgRoot,
        'android/src/main/java/com/pushdoctor/miui/PushDoctorMiuiModule.kt'
      ),
      'utf8'
    );
    for (const m of methods)
      expect(mod).toMatch(new RegExp(`override fun ${m}\\(`));
  });
});
