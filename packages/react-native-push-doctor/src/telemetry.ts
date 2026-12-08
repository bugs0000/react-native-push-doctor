/**
 * Opt-in anonymous telemetry (G9). OFF unless configureTelemetry() is
 * called with an endpoint or callback. No default endpoint exists. Events
 * carry only {intentId, purpose, makerKey, rom, romVersion, sdk, outcome,
 * datasetVersion, libraryVersion}: no device ids, no user ids.
 */
import type { TelemetryEvent, TelemetryOptions } from './contract';

let options: TelemetryOptions | null = null;
let queue: TelemetryEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function configureTelemetry(next: TelemetryOptions | null): void {
  options = next && (next.endpoint || next.onEvent) ? next : null;
  if (!options) {
    queue = [];
  }
}

export function telemetryEnabled(): boolean {
  return options !== null;
}

export function emitTelemetry(event: TelemetryEvent): void {
  if (!options) {
    return;
  }
  try {
    options.onEvent?.(event);
  } catch {
    // never let a callback break fix()
  }
  if (options.endpoint) {
    queue.push(event);
    if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        void flushTelemetry();
      }, 2000);
    }
  }
}

/** Send queued events now. Resolves the number sent (0 on failure). */
export async function flushTelemetry(): Promise<number> {
  const endpoint = options?.endpoint;
  if (!endpoint || queue.length === 0) {
    return 0;
  }
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const batch = queue;
  queue = [];
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers ?? {}),
      },
      body: JSON.stringify(batch),
    });
    return res.ok ? batch.length : 0;
  } catch {
    return 0;
  }
}
