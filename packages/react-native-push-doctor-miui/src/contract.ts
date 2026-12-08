/**
 * Frozen shared contract (push-doctor/CONTRACT.md, "CONTRACT FROZEN 2026-12-07 23:45 IST").
 * Type-only re-export: erased at build time, so this package has NO runtime dependency on
 * react-native-push-doctor (it stays an optional peer; getMiuiAutostartState() works alone).
 */
export type {
  Candidate,
  Confidence,
  DiagnosisItem,
  DiagnosisProbe,
  Evidence,
  EvidenceValue,
  FixAction,
  ItemSource,
  OemDataset,
  Platform,
  Profile,
  ProbeContext,
  Purpose,
  RomId,
  Severity,
  Status,
} from 'react-native-push-doctor/contract';
