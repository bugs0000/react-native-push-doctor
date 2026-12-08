/**
 * useDiagnosis(): data-only hook (the visual screen lives in
 * react-native-push-doctor/ui). Runs diagnose() on mount and when the app
 * returns to the foreground; fix() resolves after the re-check.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type {
  DiagnosisItem,
  DiagnosisReport,
  FixOptions,
  FixResult,
  UseDiagnosisOptions,
  UseDiagnosisResult,
} from '../contract';
import { itemKey } from '../contract';
import { attest as attestItem, diagnose, getLastReport } from '../diagnose';
import { fix as fixItem } from '../fix';

export function useDiagnosis(
  options: UseDiagnosisOptions = {}
): UseDiagnosisResult {
  const [report, setReport] = useState<DiagnosisReport | null>(null);
  const [loading, setLoading] = useState<boolean>(options.auto !== false);
  const [error, setError] = useState<Error | null>(null);
  const [fixing, setFixing] = useState<string | null>(null);
  const [lastFix, setLastFix] = useState<FixResult | null>(null);
  const optsRef = useRef(options);
  optsRef.current = options;
  // Count, not a flag: with overlapping fixes the first to finish must not
  // re-enable the foreground refresh while another is still waiting.
  const fixingCount = useRef(0);
  const mounted = useRef(true);
  const seq = useRef(0);

  const refresh = useCallback(async (): Promise<DiagnosisReport | null> => {
    const id = ++seq.current;
    setLoading(true);
    try {
      const {
        auto: _a,
        refreshOnForeground: _r,
        ...diagOpts
      } = optsRef.current;
      const r = await diagnose(diagOpts);
      if (mounted.current && id === seq.current) {
        setReport(r);
        setError(null);
      }
      return r;
    } catch (e) {
      if (mounted.current && id === seq.current) {
        setError(e instanceof Error ? e : new Error(String(e)));
      }
      return null;
    } finally {
      if (mounted.current && id === seq.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (optsRef.current.auto !== false) {
      void refresh();
    }
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (options.refreshOnForeground === false) {
      return undefined;
    }
    const sub = AppState.addEventListener('change', (s) => {
      // fix() runs its own re-check; skip while one is pending.
      if (s === 'active' && fixingCount.current === 0) {
        void refresh();
      }
    });
    return () => sub.remove();
  }, [options.refreshOnForeground, refresh]);

  const fix = useCallback(
    async (
      item: DiagnosisItem | string,
      fixOptions?: FixOptions
    ): Promise<FixResult> => {
      const key = typeof item === 'string' ? item : itemKey(item);
      fixingCount.current += 1;
      setFixing(key);
      try {
        const r = await fixItem(item, fixOptions);
        if (mounted.current) {
          setLastFix(r);
          // fix() already re-ran diagnose() when it re-checked: reuse that
          // report instead of a second native snapshot (FCM token wait etc.).
          const last = r.after ? getLastReport() : null;
          if (last) {
            seq.current += 1; // supersede any refresh still in flight
            setReport(last);
            setError(null);
            setLoading(false);
          } else {
            await refresh();
          }
        }
        return r;
      } finally {
        fixingCount.current -= 1;
        if (mounted.current && fixingCount.current === 0) {
          setFixing(null);
        }
      }
    },
    [refresh]
  );

  const attest = useCallback(
    async (item: DiagnosisItem | string, value: boolean) => {
      await attestItem(item, value);
      await refresh();
    },
    [refresh]
  );

  return { report, loading, error, refresh, fix, fixing, lastFix, attest };
}
