import { TurboModuleRegistry, type TurboModule } from 'react-native';

/**
 * Codegen spec (New Architecture). Results are untyped maps on purpose: the TS wrapper in
 * ../index.ts validates every field, so a vendor-specific surprise can never crash JS.
 * Every method RESOLVES; none rejects.
 */
export interface Spec extends TurboModule {
  getRomInfo(): Promise<Object>;
  getAutostartState(
    allowHiddenApiBypass: boolean,
    crossCheck: boolean,
    rungs: ReadonlyArray<string>
  ): Promise<Object>;
  getBatterySaverState(): Promise<Object>;
  openSettings(
    target: string,
    candidatesJson: string,
    includeDefaults: boolean
  ): Promise<Object>;
}

// `get`, not `getEnforcing`: a missing module (iOS, old arch, not rebuilt) must become
// `unknown` / `not_applicable`, never a red screen.
export default TurboModuleRegistry.get<Spec>('PushDoctorMiui');
