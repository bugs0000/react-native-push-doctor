/** Run a promise from an event handler without leaking an unhandled rejection. */
export function fire(p: Promise<unknown> | undefined | null): void {
  p?.catch(() => undefined);
}
