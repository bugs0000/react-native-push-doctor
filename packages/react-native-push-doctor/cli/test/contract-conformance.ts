/**
 * Typecheck-only test (never executed): proves the CLI's mirrored contract
 * types stay assignable to the FROZEN shared contract in ../../src/contract.ts.
 * Run: tsc -p test/tsconfig.conformance.json (part of `typecheck:cli`).
 * If the frozen contract changes incompatibly, this file stops compiling.
 */
import type * as Frozen from '../../src/contract';
import type {
  CliDiagnosisItem,
  ContractConfidence,
  ContractPlatform,
  FixAction,
  ItemCategory,
  Status,
} from '../src/contract';
import type { Profile, Severity } from '../src/types';

type Assert<T extends true> = T;
type Extends<A, B> = [A] extends [B] ? true : false;
type Same<A, B> = Extends<A, B> extends true ? Extends<B, A> : false;

// Every item the CLI emits is a valid frozen DiagnosisItem (extra optional fields are allowed).
export type _item = Assert<Extends<CliDiagnosisItem, Frozen.DiagnosisItem>>;
export type _fix = Assert<
  Extends<FixAction, NonNullable<Frozen.DiagnosisItem['fix']>>
>;

// Enumerations are identical, not just compatible.
export type _severity = Assert<Same<Severity, Frozen.Severity>>;
export type _profile = Assert<Same<Profile, Frozen.Profile>>;
export type _status = Assert<Same<Status, Frozen.Status>>;
export type _confidence = Assert<Same<ContractConfidence, Frozen.Confidence>>;
export type _platform = Assert<Same<ContractPlatform, Frozen.Platform>>;
export type _category = Assert<Same<ItemCategory, Frozen.ItemCategory>>;
