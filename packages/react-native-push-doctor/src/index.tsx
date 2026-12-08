/**
 * react-native-push-doctor
 *
 * Find out why push notifications don't arrive (Android OEM battery
 * killers, blocked channels, FCM priority downgrades, iOS settings) and fix
 * them in one tap.
 *
 *   const report = await diagnose({ profile: 'chat', channels: ['messages'] });
 *   const problem = report.items.find((i) => i.status === 'problem');
 *   if (problem) await fix(problem);
 */
export * from './contract';
export {
  BASE_SEVERITY,
  PROFILE_WEIGHTS,
  compareItems,
  rankItem,
  resolveWeights,
  scoreItems,
  shiftSeverity,
  weightFor,
} from './severity';
export { diagnose, attest, clearAttestations, getLastReport } from './diagnose';
export {
  fix,
  openSettings,
  requestNotificationPermission,
  type OpenSettingsResult,
} from './fix';
export { useDiagnosis } from './hooks/useDiagnosis';
export {
  configureDatasetRefresh,
  refreshDataset,
  getDataset,
  getBundledDataset,
} from './dataset/store';
export { configureTelemetry, flushTelemetry } from './telemetry';
export {
  recordRemoteMessage,
  recordExpoNotification,
  clearPriorityHistory,
  type PriorityMessage,
} from './adapters/fcm';
export { registerProbe, getRegisteredProbes } from './probes';
export { PushDoctorError } from './native';
export { LIBRARY_VERSION } from './version';
