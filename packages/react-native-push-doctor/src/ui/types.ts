import type { FixResult } from '../contract';

/**
 * What the card shows while / after fix() runs.
 *   opening  fix() called, Settings not open yet
 *   away     app went to background (user is in Settings)
 *   checking app is active again; waiting for fix() to resolve (re-check)
 *   fixed    stateChanged === true
 *   still    stateChanged === false (show steps)
 *   ask      stateChanged === 'unknown' (ask the user, then attest)
 *   manual   nothing could open (opened === null) or fix unavailable
 *   failed   fix() threw
 */
export type FixPhase =
  | 'opening'
  | 'away'
  | 'checking'
  | 'fixed'
  | 'still'
  | 'ask'
  | 'manual'
  | 'failed';

export interface FixUiState {
  phase: FixPhase;
  result?: FixResult;
  error?: Error;
}
