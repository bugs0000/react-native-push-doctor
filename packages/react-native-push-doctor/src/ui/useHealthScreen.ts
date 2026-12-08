/**
 * useHealthScreen(): everything the health screen does, without the
 * visuals. Use it to build a fully custom screen, or pass its result to
 * <NotificationHealthScreen controller={...} />.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import type {
  DiagnosisItem,
  DiagnosisReport,
  FixResult,
  UseDiagnosisOptions,
  UseDiagnosisResult,
} from '../contract';
import { useDiagnosis } from '../hooks/useDiagnosis';
import type { HealthItemView, HealthView } from './adapter';
import { buildView, summaryText } from './adapter';
import { formatReportText, shareReport } from './report';
import type { ResolvedSteps, StepTemplate } from './steps';
import { STEP_TEMPLATES, resolveSteps } from './steps';
import type { HealthStrings, SectionKey } from './strings';
import { EN, fmt } from './strings';
import type { FixUiState } from './types';

export interface UseHealthScreenOptions extends UseDiagnosisOptions {
  /**
   * Bring your own data source (tests, a report from your server, a custom
   * runner). When set, the built-in useDiagnosis() stays idle.
   */
  diagnosis?: UseDiagnosisResult;
  /** Read-only: show this report; fixes are disabled unless `diagnosis` is set. */
  report?: DiagnosisReport | null;
  strings?: HealthStrings;
  appName?: string;
  showNotApplicable?: boolean;
  hideItem?: (item: DiagnosisItem) => boolean;
  sortItems?: (a: DiagnosisItem, b: DiagnosisItem) => number;
  sectionOrder?: readonly SectionKey[];
  /** Extra / translated step templates, merged over the defaults. */
  stepTemplates?: Record<string, StepTemplate>;
  /** Replace the steps for any item. Return undefined to use the default. */
  stepsFor?: (item: DiagnosisItem) => ResolvedSteps | undefined;
  /** How long a "Fixed" card stays in place before moving to Passed, ms (default 2600). */
  fixedHoldMs?: number;
  onFixResult?: (result: FixResult, item: DiagnosisItem) => void;
  onFixError?: (error: Error, item: DiagnosisItem) => void;
  onAttest?: (item: DiagnosisItem, value: boolean) => void;
  /** Replace the share action (e.g. copy to clipboard with your own library). */
  onShareReport?: (report: DiagnosisReport, text: string) => void;
}

export interface HealthScreenController {
  report: DiagnosisReport | null;
  view: HealthView | null;
  loading: boolean;
  /** A re-check is running while a report is already shown. */
  checking: boolean;
  error: Error | null;
  summary: { headline: string; sub: string };
  fixStates: Readonly<Record<string, FixUiState>>;
  /** Any fix in flight or waiting for the user's answer. */
  fixingActive: boolean;
  fixedCount: number;
  stepsFor: (view: HealthItemView) => ResolvedSteps;
  fix: (view: HealthItemView) => Promise<void>;
  attest: (view: HealthItemView, value: boolean) => Promise<void>;
  /** "I did it": re-check and clear the card state. */
  done: (view: HealthItemView) => Promise<void>;
  refresh: () => Promise<void>;
  dismiss: (key: string) => void;
  sheet: {
    view: HealthItemView | null;
    open: (v: HealthItemView) => void;
    close: () => void;
  };
  dev: { visible: boolean; show: () => void; hide: () => void };
  share: () => Promise<void>;
  canFix: boolean;
}

export function useHealthScreen(
  options: UseHealthScreenOptions = {}
): HealthScreenController {
  const {
    diagnosis: injected,
    report: staticReport,
    strings = EN,
    appName = 'this app',
    fixedHoldMs = 2600,
    showNotApplicable,
    hideItem,
    sortItems,
    sectionOrder,
    stepTemplates,
    stepsFor: stepsOverride,
    onFixResult,
    onFixError,
    onAttest,
    onShareReport,
  } = options;
  const external = !!injected || staticReport !== undefined;

  // Only documented DiagnoseOptions reach diagnose(); screen props never leak.
  // Hooks are unconditional; the built-in source idles when data is injected.
  const builtIn = useDiagnosis({
    profile: options.profile,
    channels: options.channels,
    include: options.include,
    exclude: options.exclude,
    usesExactAlarms: options.usesExactAlarms,
    usesFullScreenIntent: options.usesFullScreenIntent,
    usesSilentPush: options.usesSilentPush,
    checkFcmToken: options.checkFcmToken,
    timeoutMs: options.timeoutMs,
    probes: options.probes,
    dataset: options.dataset,
    includeHealthy: options.includeHealthy,
    auto: external ? false : options.auto,
    refreshOnForeground: external ? false : options.refreshOnForeground,
  });
  const source: UseDiagnosisResult | null =
    injected ?? (staticReport !== undefined ? null : builtIn);
  const report =
    staticReport !== undefined && !injected
      ? staticReport
      : (source?.report ?? null);

  const [fixStates, setFixStates] = useState<Record<string, FixUiState>>({});
  const [pins, setPins] = useState<Record<string, DiagnosisItem>>({});
  const [fixedCount, setFixedCount] = useState(0);
  const [sheetView, setSheetView] = useState<HealthItemView | null>(null);
  const [devVisible, setDevVisible] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const mounted = useRef(true);
  // One Settings round trip at a time: a second fix while one is in flight
  // would race the re-check and leave two cards in "checking".
  const inFlight = useRef(false);
  const stringsRef = useRef(strings);
  stringsRef.current = strings;

  useEffect(() => {
    mounted.current = true;
    const t = timers.current;
    return () => {
      mounted.current = false;
      t.forEach(clearTimeout);
    };
  }, []);

  const setPhase = useCallback((key: string, s: FixUiState | null) => {
    setFixStates((prev) => {
      const next = { ...prev };
      if (s) {
        next[key] = s;
      } else {
        delete next[key];
      }
      return next;
    });
  }, []);

  const unpin = useCallback((key: string) => {
    setPins((p) => {
      if (!(key in p)) {
        return p;
      }
      const n = { ...p };
      delete n[key];
      return n;
    });
  }, []);

  // Cosmetic phase changes while the user is in Settings.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && inFlight.current) {
        // iOS has no live regions: say that the app is checking again.
        AccessibilityInfo.announceForAccessibility?.(
          stringsRef.current.announce.checking
        );
      }
      setFixStates((prev) => {
        let changed = false;
        const next: Record<string, FixUiState> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (s !== 'active' && v.phase === 'opening') {
            next[k] = { ...v, phase: 'away' };
            changed = true;
          } else if (s === 'active' && v.phase === 'away') {
            next[k] = { ...v, phase: 'checking' };
            changed = true;
          } else {
            next[k] = v;
          }
        }
        return changed ? next : prev;
      });
    });
    return () => sub.remove();
  }, []);

  const fixedKeys = useMemo(
    () =>
      new Set(
        Object.entries(fixStates)
          .filter(([, v]) => v.phase === 'fixed')
          .map(([k]) => k)
      ),
    [fixStates]
  );

  const view = useMemo<HealthView | null>(() => {
    if (!report) {
      return null;
    }
    return buildView(report, {
      strings,
      appName,
      showNotApplicable,
      hide: hideItem,
      sortItems,
      sectionOrder,
      overrides: pins,
      displayAsFixed: fixedKeys,
    });
  }, [
    report,
    strings,
    appName,
    showNotApplicable,
    hideItem,
    sortItems,
    sectionOrder,
    pins,
    fixedKeys,
  ]);

  const fixingActive = Object.values(fixStates).some((s) =>
    ['opening', 'away', 'checking', 'ask'].includes(s.phase)
  );
  const summary = useMemo(() => {
    if (!view) {
      return {
        headline: strings.headline.loading,
        sub: strings.summary.loadingBody,
      };
    }
    return summaryText(view, strings, appName, {
      fixed: fixedCount,
      // Keep the "fixing" headline while a just-fixed card is still shown.
      active: fixingActive || fixedKeys.size > 0,
    });
  }, [view, strings, appName, fixedCount, fixingActive, fixedKeys]);

  const templates = useMemo(
    () =>
      stepTemplates ? { ...STEP_TEMPLATES, ...stepTemplates } : STEP_TEMPLATES,
    [stepTemplates]
  );
  const stepsFor = useCallback(
    (v: HealthItemView): ResolvedSteps =>
      stepsOverride?.(v.item) ??
      resolveSteps(v.item, report?.device ?? null, { templates }),
    [stepsOverride, report, templates]
  );

  // iOS has no live regions, so every outcome is also announced.
  const say = useCallback((text: string) => {
    AccessibilityInfo.announceForAccessibility?.(text);
  }, []);
  const announce = useCallback(
    (template: string, title: string) => say(fmt(template, { title })),
    [say]
  );

  const fix = useCallback(
    async (v: HealthItemView) => {
      if (!source || inFlight.current) {
        return;
      }
      inFlight.current = true;
      const key = v.key;
      setSheetView(null);
      // Keep the card in place (its pre-fix state) until the outcome is shown.
      setPins((p) => ({ ...p, [key]: v.item }));
      setPhase(key, { phase: 'opening' });
      try {
        const r = await source.fix(v.item);
        if (!mounted.current) {
          return;
        }
        onFixResult?.(r, v.item);
        if (r.opened === null) {
          unpin(key);
          setPhase(key, { phase: 'manual', result: r });
          say(`${v.title}: ${strings.fix.noScreen}`);
        } else if (r.stateChanged === true) {
          setFixedCount((n) => n + 1);
          setPhase(key, { phase: 'fixed', result: r });
          announce(strings.announce.fixed, v.title);
          const t = setTimeout(() => {
            unpin(key);
            setPhase(key, null);
          }, fixedHoldMs);
          timers.current.push(t);
        } else if (r.stateChanged === false) {
          unpin(key);
          setPhase(key, { phase: 'still', result: r });
          announce(strings.announce.still, v.title);
        } else {
          setPhase(key, { phase: 'ask', result: r });
          say(`${v.title}: ${strings.fix.askTitle}`);
        }
      } catch (e) {
        const err = e instanceof Error ? e : new Error(String(e));
        unpin(key);
        if (mounted.current) {
          setPhase(key, { phase: 'failed', error: err });
          say(`${v.title}: ${strings.fix.failed}`);
        }
        onFixError?.(err, v.item);
      } finally {
        inFlight.current = false;
      }
    },
    [
      source,
      setPhase,
      unpin,
      onFixResult,
      onFixError,
      announce,
      say,
      strings,
      fixedHoldMs,
    ]
  );

  const attest = useCallback(
    async (v: HealthItemView, value: boolean) => {
      const prev = fixStates[v.key];
      if (prev?.phase === 'ask' && !value) {
        // "Not yet" is not a confirmation that it's off: show the steps instead.
        unpin(v.key);
        setPhase(v.key, { ...prev, phase: 'still' });
        return;
      }
      onAttest?.(v.item, value);
      unpin(v.key);
      setPhase(v.key, null);
      if (source) {
        await source.attest(v.item, value);
      }
    },
    [fixStates, unpin, setPhase, onAttest, source]
  );

  const refresh = useCallback(async () => {
    await source?.refresh();
  }, [source]);

  const done = useCallback(
    async (v: HealthItemView) => {
      setSheetView(null);
      unpin(v.key);
      setPhase(v.key, null);
      await source?.refresh();
    },
    [source, unpin, setPhase]
  );

  const dismiss = useCallback(
    (key: string) => {
      unpin(key);
      setPhase(key, null);
    },
    [unpin, setPhase]
  );

  const share = useCallback(async () => {
    if (!report) {
      return;
    }
    if (onShareReport) {
      onShareReport(report, formatReportText(report, { strings, appName }));
      return;
    }
    await shareReport(report, { strings, appName });
  }, [report, onShareReport, strings, appName]);

  const loading = source ? source.loading && !report : !report;

  return {
    report,
    view,
    loading,
    checking: !!source?.loading && !!report,
    error: source?.error ?? null,
    summary,
    fixStates,
    fixingActive,
    fixedCount,
    stepsFor,
    fix,
    attest,
    done,
    refresh,
    dismiss,
    sheet: {
      view: sheetView,
      open: setSheetView,
      close: () => setSheetView(null),
    },
    dev: {
      visible: devVisible,
      show: () => setDevVisible(true),
      hide: () => setDevVisible(false),
    },
    share,
    canFix: !!source,
  };
}
