/**
 * Jest mock: `jest.mock('react-native-push-doctor', () => require('react-native-push-doctor/mock'))`.
 * Deterministic healthy report; every function is a jest.fn when jest exists.
 */
// Named import: also resolves under Node ESM (vitest), where the default of a CJS build is module.exports.
import { dataset as bundledDataset } from 'android-oem-settings';
import type { DiagnosisItem, DiagnosisReport, FixResult } from './contract';

// Pure data / pure functions: the real ones, so tests see real values.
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
export { PushDoctorError } from './errors';
export { LIBRARY_VERSION } from './version';

declare const jest:
  { fn: <T extends (...args: never[]) => unknown>(impl: T) => T } | undefined;
const fn = <T extends (...args: never[]) => unknown>(impl: T): T =>
  typeof jest !== 'undefined' ? jest.fn(impl) : impl;

export const mockItem: DiagnosisItem = {
  id: 'android.notifications.blocked',
  title: 'Notifications on',
  detail: 'App notifications are enabled.',
  severity: 'critical',
  baseSeverity: 'critical',
  status: 'ok',
  confidence: 'certain',
  source: {
    api: 'NotificationManagerCompat.areNotificationsEnabled',
    url: 'https://developer.android.com/reference/androidx/core/app/NotificationManagerCompat#areNotificationsEnabled()',
    kind: 'api',
  },
  evidence: { enabled: true },
  platform: 'android',
  category: 'notifications',
};

export const mockReport: DiagnosisReport = {
  schemaVersion: 1,
  items: [mockItem],
  score: 100,
  profile: null,
  device: {
    platform: 'android',
    manufacturer: 'Google',
    brand: 'google',
    model: 'Pixel',
    rom: 'stock',
    romName: 'Android',
    romVersion: '',
    sdkInt: 36,
    osVersion: '16',
    makerKey: null,
    makerName: null,
    aggressiveness: null,
  },
  datasetVersion: '0.1.0',
  datasetSource: 'bundled',
  generatedAt: '2026-01-01T00:00:00.000Z',
  libraryVersion: '0.1.0',
  durationMs: 1,
  counts: { ok: 1, problem: 0, unknown: 0, not_applicable: 0 },
};

const fixResult: FixResult = {
  itemId: mockItem.id,
  opened: null,
  attempts: [],
  stateChanged: 'unknown',
  before: mockItem,
  durationMs: 0,
};

export const diagnose = fn(async () => mockReport);
export const fix = fn(async () => fixResult);
export const openSettings = fn(async () => ({ opened: null, attempts: [] }));
export const requestNotificationPermission = fn(async () => 'granted' as const);
export const attest = fn(async () => undefined);
export const clearAttestations = fn(async () => undefined);
export const getLastReport = fn(() => mockReport);
export const configureDatasetRefresh = fn(() => undefined);
export const getBundledDataset = fn(() => bundledDataset);
export const getDataset = fn(() => ({
  dataset: bundledDataset,
  source: 'bundled' as 'bundled' | 'remote',
}));
export const refreshDataset = fn(async () => ({
  outcome: 'disabled' as const,
  datasetVersion: '0.1.0',
  source: 'bundled' as const,
}));
export const configureTelemetry = fn(() => undefined);
export const flushTelemetry = fn(async () => 0);
export const recordRemoteMessage = fn(() => false);
export const recordExpoNotification = fn(() => false);
export const clearPriorityHistory = fn(async () => undefined);
export const registerProbe = fn(() => () => undefined);
export const getRegisteredProbes = fn(() => []);
export const useDiagnosis = fn(() => ({
  report: mockReport,
  loading: false,
  error: null,
  refresh: async () => mockReport,
  fix: async () => fixResult,
  fixing: null,
  lastFix: null,
  attest: async () => undefined,
}));
export * from './contract';
