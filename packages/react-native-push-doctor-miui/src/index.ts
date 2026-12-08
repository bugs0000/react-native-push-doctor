/**
 * react-native-push-doctor-miui
 *
 * Opt-in add-on for react-native-push-doctor. Reads the Xiaomi MIUI / HyperOS "Autostart" state
 * through narrowly scoped non-SDK calls and answers `unknown` whenever it cannot be sure.
 * Standalone: getMiuiAutostartState(). With core: diagnose({ probes: [miuiProbe()] }).
 */
export * from './api';
export {
  ITEM_IDS,
  MIUI_PROBE_ID,
  autostartItem,
  batteryItem,
  miuiProbe,
  probeFailureItem,
  registerMiuiProbe,
  type MiuiProbeOptions,
} from './probe';
export {
  autostartFix,
  batteryFix,
  candidateIds,
  compareVersions,
  fromDatasetCandidate,
} from './datasetFix';
export type {
  Confidence,
  DiagnosisItem,
  DiagnosisProbe,
  FixAction,
  ProbeContext,
} from './contract';
