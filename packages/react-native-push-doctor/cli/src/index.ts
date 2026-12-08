/** Programmatic API: `require('react-native-push-doctor/cli')` (exposed through the package `exports` map). */
export { main, allRuleMetas } from './main';
export {
  runCheck,
  runPayloadLint,
  prepare,
  type CheckOptions,
  type CheckResult,
  type PayloadOptions,
} from './run';
export {
  toJsonReport,
  exitCodeFor,
  scoreOf,
  type JsonReport,
  type RunReport,
} from './output/report';
export { toSarif } from './output/sarif';
export { toGithub } from './output/github';
export {
  toDiagnosisItem,
  CONTRACT_VERSION,
  type CliDiagnosisItem,
} from './contract';
export type { RulePlugin } from './config';
export type { RuleDef } from './rules/define';
export type { CheckContext } from './rules/context';
export type {
  Finding,
  ResolvedFinding,
  RuleMeta,
  Severity,
  Profile,
} from './types';
