/**
 * Native probe values: either the raw value, or a marker object telling why
 * it could not be read. Keeps "unknown" honest end-to-end.
 */
export type Unsupported = { __unsupported: string };
export type ProbeError = { __error: string };
export type Probe<T> = T | Unsupported | ProbeError;

export function isUnsupported(v: unknown): v is Unsupported {
  return typeof v === 'object' && v !== null && '__unsupported' in v;
}
export function isProbeError(v: unknown): v is ProbeError {
  return typeof v === 'object' && v !== null && '__error' in v;
}
/** The raw value, or undefined when unsupported / failed / missing. */
export function val<T>(v: Probe<T> | undefined | null): T | undefined {
  if (v === undefined || v === null || isUnsupported(v) || isProbeError(v)) {
    return undefined;
  }
  return v as T;
}
/** Why a probe has no value ("sdk<28", "error: ...", "missing"). */
export function reason(v: unknown): string {
  if (isUnsupported(v)) {
    return v.__unsupported;
  }
  if (isProbeError(v)) {
    return `error: ${v.__error}`;
  }
  return v === undefined || v === null ? 'missing' : 'ok';
}
