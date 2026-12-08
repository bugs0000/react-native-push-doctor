/**
 * Global probe registry (additive, contract v1.1). Add-ons register once at
 * startup; diagnose() merges these with `options.probes` (same id: the
 * per-call probe wins), so useDiagnosis() and the UI screen pick them up
 * without threading `probes` through every call.
 */
import type { DiagnosisProbe } from './contract';

const registry = new Map<string, DiagnosisProbe>();

/** Register a probe for every diagnose() call. Returns an unregister function. */
export function registerProbe(probe: DiagnosisProbe): () => void {
  registry.set(probe.id, probe);
  return () => {
    if (registry.get(probe.id) === probe) {
      registry.delete(probe.id);
    }
  };
}

export function getRegisteredProbes(): DiagnosisProbe[] {
  return Array.from(registry.values());
}

/** Registered probes + per-call probes, de-duplicated by id (per-call wins). */
export function resolveProbes(
  extra: readonly DiagnosisProbe[] | undefined
): DiagnosisProbe[] {
  const byId = new Map(registry);
  for (const p of extra ?? []) {
    byId.set(p.id, p);
  }
  return Array.from(byId.values());
}
