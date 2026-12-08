import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  View,
  useColorScheme,
} from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import type { DiagnosisReport } from '../contract';
import { fire } from './fire';
import type { HealthItemView, HealthSection } from './adapter';
import { deviceName } from './adapter';
import { HealthUIProvider, useHealthUI } from './context';
import { DevPanel } from './DevPanel';
import { FixButton } from './FixButton';
import { GuidedStepsSheet } from './GuidedSteps';
import { HealthSummary } from './HealthSummary';
import { IssueCard } from './IssueCard';
import type { IssueCardProps } from './IssueCard';
import { getSafeArea } from './optional';
import { Icon, T } from './primitives';
import {
  Collapsible,
  DeviceDetails,
  Group,
  GroupDivider,
  MinorRow,
  PassedRow,
  SectionHeader,
} from './Sections';
import type { HealthStrings, SectionKey } from './strings';
import { fmt, mergeStrings } from './strings';
import type {
  ColorSchemeName,
  DeepPartial,
  HealthTheme,
  PlatformLook,
} from './theme';
import { createHealthTheme } from './theme';
import type {
  HealthScreenController,
  UseHealthScreenOptions,
} from './useHealthScreen';
import { useHealthScreen } from './useHealthScreen';

export interface Insets {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export interface NotificationHealthScreenProps extends Omit<
  UseHealthScreenOptions,
  'strings'
> {
  /** Your app's name, used in copy ("Battery setting stops {app}..."). */
  appName?: string;
  /** Fully control the screen with your own useHealthScreen() result. */
  controller?: HealthScreenController;

  // ---- look ----
  /** 'auto' follows the system (default). */
  colorScheme?: 'auto' | ColorSchemeName;
  /** Android (Material) or iOS look. Default: the running platform. */
  look?: PlatformLook;
  /** One brand colour re-skins buttons, links and tints. */
  accent?: string;
  /** Token overrides, applied over the built-in light/dark theme. */
  themeOverrides?: DeepPartial<HealthTheme>;
  /** Or a complete theme (wins over everything above). */
  theme?: HealthTheme | ((scheme: ColorSchemeName) => HealthTheme);
  /** Any copy override or a full language pack (deep partial). */
  strings?: DeepPartial<HealthStrings>;
  /** false = never use react-native-svg even when installed. */
  useSvg?: boolean;
  /** Force reduce-motion on/off (default: system setting). */
  reduceMotion?: boolean;
  /** Force right-to-left (default: I18nManager.isRTL). */
  rtl?: boolean;

  // ---- layout ----
  /** Built-in header with title, back and share (default true). Turn off inside a navigator that has its own header. */
  showHeader?: boolean;
  title?: string;
  onBack?: () => void;
  /** Extra header actions (end side). */
  headerRight?: ReactNode;
  /** Ring centre: number to fix (default) or 0-100 score. */
  summaryValue?: 'count' | 'score';
  showProfile?: boolean;
  /** "Checked by the system" line under each card (default true). */
  showSource?: boolean;
  showFooter?: boolean;
  showPrivacyNote?: boolean;
  /** "More help" links (dontkillmyapp.com maker pages) in the steps sheet (default true). */
  showStepLinks?: boolean;
  /** Open a help link yourself (in-app browser). Default: `Linking.openURL`. */
  onOpenLink?: (url: string) => void;
  /** Developer view with raw evidence (default __DEV__). */
  devMode?: boolean;
  /** Sections collapsed at first (default ['ok', 'info', 'notApplicable']; 'ok' opens when there is nothing to fix). */
  collapsedSections?: readonly SectionKey[];
  /** Pull to re-check (default true). */
  pullToRefresh?: boolean;
  /** Safe-area insets. Default: react-native-safe-area-context when installed. */
  insets?: Insets;
  safeAreaEdges?: readonly ('top' | 'bottom' | 'left' | 'right')[];

  // ---- slots (every part is replaceable) ----
  renderHeader?: (c: HealthScreenController, defaults: ReactNode) => ReactNode;
  renderSummary?: (c: HealthScreenController, defaults: ReactNode) => ReactNode;
  renderSectionHeader?: (
    section: HealthSection,
    defaults: ReactNode
  ) => ReactNode;
  renderIssueCard?: (
    view: HealthItemView,
    props: IssueCardProps,
    defaults: ReactNode
  ) => ReactNode;
  renderMinorRow?: (view: HealthItemView, defaults: ReactNode) => ReactNode;
  renderPassedRow?: (view: HealthItemView, defaults: ReactNode) => ReactNode;
  renderFooter?: (c: HealthScreenController, defaults: ReactNode) => ReactNode;
  renderLoading?: (c: HealthScreenController) => ReactNode;
  renderError?: (error: Error, retry: () => void) => ReactNode;
  renderEmpty?: (c: HealthScreenController) => ReactNode;
  /** Extra content above the summary / below the footer. */
  ListHeaderComponent?: ReactNode;
  ListFooterComponent?: ReactNode;

  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

const DEFAULT_COLLAPSED: readonly SectionKey[] = [
  'ok',
  'info',
  'notApplicable',
];

/**
 * Drop-in notification health screen.
 *
 *   <NotificationHealthScreen appName="Chat" profile="chat" channels={['messages']} />
 */
export function NotificationHealthScreen(props: NotificationHealthScreenProps) {
  const system = useColorScheme();
  const scheme: ColorSchemeName =
    props.colorScheme && props.colorScheme !== 'auto'
      ? props.colorScheme
      : system === 'dark'
        ? 'dark'
        : 'light';
  const { theme: themeProp, look, accent, themeOverrides } = props;
  const theme = useMemo<HealthTheme>(() => {
    if (typeof themeProp === 'function') {
      return themeProp(scheme);
    }
    if (themeProp) {
      return themeProp;
    }
    return createHealthTheme({
      scheme,
      look,
      accent,
      overrides: themeOverrides,
    });
  }, [themeProp, scheme, look, accent, themeOverrides]);
  const strings = useMemo(() => mergeStrings(props.strings), [props.strings]);
  const appName = props.appName ?? 'this app';

  return (
    <HealthUIProvider
      theme={theme}
      strings={strings}
      appName={appName}
      useSvg={props.useSvg}
      reduceMotion={props.reduceMotion}
      rtl={props.rtl}
    >
      {props.controller ? (
        <ScreenBody {...props} c={props.controller} />
      ) : (
        <WithController {...props} strings={strings} appName={appName} />
      )}
    </HealthUIProvider>
  );
}

function WithController(
  props: Omit<NotificationHealthScreenProps, 'strings'> & {
    strings: HealthStrings;
    appName: string;
  }
) {
  // useHealthScreen picks only the options it knows; screen props are ignored.
  const c = useHealthScreen(props);
  return <ScreenBody {...props} strings={undefined} c={c} />;
}

function ScreenBody(
  props: NotificationHealthScreenProps & { c: HealthScreenController }
) {
  const { c } = props;
  const { theme, strings, reduceMotion } = useHealthUI();
  const col = theme.colors;
  const sp = theme.spacing;
  const devMode =
    props.devMode ?? (typeof __DEV__ !== 'undefined' ? __DEV__ : false);
  const showHeader = props.showHeader !== false;
  const view = c.view;
  const nothingToFix = !!view && view.counts.problems === 0;
  const notChecked = view?.verdict === 'notChecked';
  const initialCollapsed = props.collapsedSections ?? DEFAULT_COLLAPSED;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpen = (k: SectionKey) =>
    open[k] ??
    (k === 'ok' && !props.collapsedSections
      ? nothingToFix
      : k === 'info' && notChecked && !props.collapsedSections
        ? true
        : !initialCollapsed.includes(k));
  const toggle = (k: SectionKey) => {
    if (!reduceMotion) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setOpen((o) => ({ ...o, [k]: !isOpen(k) }));
  };

  // ---------------- header ----------------
  const title = props.title ?? strings.title;
  const shareBtn = c.report ? (
    <Pressable
      onPress={() => fire(c.share())}
      accessibilityRole="button"
      accessibilityLabel={strings.footer.share}
      hitSlop={8}
      style={{
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 24,
      }}
      testID="health-header-share"
    >
      <Icon
        name="share"
        color={theme.look === 'ios' ? col.accentText : col.text}
      />
    </Pressable>
  ) : null;
  const headerDefault = showHeader ? (
    theme.look === 'android' ? (
      <View
        style={{
          height: 64,
          flexDirection: 'row',
          alignItems: 'center',
          paddingStart: 4,
          paddingEnd: 8,
          gap: 4,
        }}
      >
        {props.onBack ? (
          <Pressable
            onPress={props.onBack}
            accessibilityRole="button"
            accessibilityLabel={strings.back}
            hitSlop={8}
            style={{
              width: 48,
              height: 48,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="arrowBack" size={24} flipRtl />
          </Pressable>
        ) : (
          <View style={{ width: 12 }} />
        )}
        <T
          variant="largeTitle"
          accessibilityRole="header"
          style={{ flex: 1 }}
          numberOfLines={1}
        >
          {title}
        </T>
        {props.headerRight}
        {shareBtn}
      </View>
    ) : (
      <View style={{ paddingHorizontal: sp.screen, paddingTop: 4 }}>
        <View
          style={{
            height: 44,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {props.onBack ? (
            <Pressable
              onPress={props.onBack}
              accessibilityRole="button"
              accessibilityLabel={strings.back}
              hitSlop={8}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 44,
              }}
            >
              <Icon
                name="back"
                color={col.accentText}
                strokeWidth={2.4}
                flipRtl
              />
              <T variant="row" color={col.accentText} style={{ fontSize: 17 }}>
                {strings.back}
              </T>
            </Pressable>
          ) : (
            <View />
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {props.headerRight}
            {shareBtn}
          </View>
        </View>
        <T
          variant="largeTitle"
          accessibilityRole="header"
          style={{ paddingTop: 2, paddingBottom: 6 }}
        >
          {title}
        </T>
      </View>
    )
  ) : null;
  const header = props.renderHeader
    ? props.renderHeader(c, headerDefault)
    : headerDefault;

  // ---------------- error / loading / empty ----------------
  let body: ReactNode;
  if (c.error && !c.report) {
    const native = /not linked|E_NATIVE_UNAVAILABLE/i.test(c.error.message);
    body = props.renderError ? (
      props.renderError(c.error, () => fire(c.refresh()))
    ) : (
      <View
        testID="health-error"
        style={{ paddingTop: 60, paddingHorizontal: 12, alignItems: 'center' }}
      >
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: theme.radii.group,
            borderWidth: 1,
            borderColor: col.border,
            backgroundColor: col.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon
            name="phone"
            size={34}
            color={col.textMuted}
            strokeWidth={1.6}
          />
        </View>
        <T
          variant="sheetTitle"
          accessibilityRole="header"
          style={{ marginTop: 20, textAlign: 'center' }}
        >
          {strings.error.title}
        </T>
        <T
          variant="body"
          color={col.textMuted}
          style={{ marginTop: 8, textAlign: 'center' }}
        >
          {native
            ? strings.error.nativeMissing
            : fmt(strings.error.body, { message: c.error.message })}
        </T>
        <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 24 }}>
          <FixButton
            label={strings.error.retry}
            onPress={() => fire(c.refresh())}
            block
            testID="health-retry"
          />
        </View>
      </View>
    );
  } else if (c.loading || !view) {
    body = props.renderLoading ? (
      props.renderLoading(c)
    ) : (
      <View testID="health-loading">
        <HealthSummary
          view={null}
          headline={strings.headline.loading}
          sub={strings.summary.loadingBody}
          loading
          showMeta={false}
        />
        <Group style={{ marginTop: 28 }}>
          {[0, 1, 2].map((i) => (
            <View key={i}>
              {i > 0 ? <GroupDivider inset={52} /> : null}
              <View style={{ padding: 16, flexDirection: 'row', gap: 12 }}>
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: col.surfaceMuted,
                  }}
                />
                <View style={{ flex: 1, gap: 8 }}>
                  <View
                    style={{
                      height: 14,
                      width: '70%',
                      borderRadius: 4,
                      backgroundColor: col.surfaceMuted,
                    }}
                  />
                  <View
                    style={{
                      height: 10,
                      width: '95%',
                      borderRadius: 4,
                      backgroundColor: col.surfaceMuted,
                    }}
                  />
                  <View
                    style={{
                      height: 10,
                      width: '55%',
                      borderRadius: 4,
                      backgroundColor: col.surfaceMuted,
                    }}
                  />
                </View>
              </View>
            </View>
          ))}
        </Group>
      </View>
    );
  } else if (view.items.length === 0) {
    body = props.renderEmpty ? (
      props.renderEmpty(c)
    ) : (
      <View
        testID="health-empty"
        style={{ paddingTop: 60, alignItems: 'center', paddingHorizontal: 12 }}
      >
        <T variant="sheetTitle" accessibilityRole="header">
          {strings.empty.title}
        </T>
        <T
          variant="body"
          color={col.textMuted}
          style={{ marginTop: 8, textAlign: 'center' }}
        >
          {strings.empty.body}
        </T>
      </View>
    );
  } else {
    const summaryDefault = (
      <HealthSummary
        view={view}
        headline={c.summary.headline}
        sub={c.summary.sub}
        summaryValue={props.summaryValue}
        checking={c.checking}
        checkedAt={c.report?.generatedAt}
        onRecheck={() => fire(c.refresh())}
        showProfile={props.showProfile !== false}
      />
    );
    const anyBack = Object.values(c.fixStates).some(
      (s) => s.phase === 'checking'
    );
    body = (
      <>
        {props.renderSummary
          ? props.renderSummary(c, summaryDefault)
          : summaryDefault}
        {anyBack ? (
          <View
            accessibilityLiveRegion="polite"
            style={{
              flexDirection: 'row',
              gap: 12,
              alignItems: 'center',
              marginTop: 16,
              paddingVertical: 12,
              paddingHorizontal: 14,
              borderRadius: theme.radii.icon,
              backgroundColor: col.accentSoft,
            }}
          >
            <T
              variant="caption"
              style={{ fontSize: 14, lineHeight: 19, flex: 1 }}
            >
              <T
                variant="caption"
                weight="600"
                style={{ fontSize: 14, lineHeight: 19 }}
              >
                {strings.fix.welcomeBack}{' '}
              </T>
              {strings.fix.welcomeBackBody}
            </T>
          </View>
        ) : null}
        {view.sections.map((s) => renderSection(s))}
        {props.showFooter !== false ? renderFooter() : null}
      </>
    );
  }

  function renderSection(s: HealthSection) {
    const headerNode = (
      <SectionHeader
        sectionKey={s.key}
        title={s.title}
        count={s.key === 'info' ? undefined : s.items.length}
      />
    );
    const head = props.renderSectionHeader
      ? props.renderSectionHeader(s, headerNode)
      : headerNode;
    let content: ReactNode;
    if (s.key === 'ok' || s.key === 'notApplicable') {
      const label = fmt(
        s.key === 'ok'
          ? strings.list.passedRows
          : strings.list.notApplicableRows,
        { count: s.items.length }
      );
      content = (
        <Collapsible
          label={label}
          expanded={isOpen(s.key)}
          onToggle={() => toggle(s.key)}
          testID={`health-collapse-${s.key}`}
        >
          {s.items.map((v) => {
            const d = <PassedRow key={v.key} view={v} divider />;
            return props.renderPassedRow ? (
              <View key={v.key}>{props.renderPassedRow(v, d)}</View>
            ) : (
              d
            );
          })}
        </Collapsible>
      );
    } else if (s.key === 'info' && notChecked) {
      // Device fields are all "unknown" here. Developers get the runtime's
      // reason (e.g. "not linked in this build"); users see the summary only.
      const reason = s.items[0]?.item;
      return devMode && reason ? (
        <View key={s.key} style={{ marginTop: 28 }}>
          <View
            testID="health-notchecked-dev"
            style={{
              padding: 14,
              borderRadius: theme.radii.group,
              backgroundColor: col.surfaceMuted,
              gap: 4,
            }}
          >
            <T variant="caption" weight="600">
              {reason.title}
            </T>
            <T variant="caption" color={col.textMuted}>
              {reason.detail}
            </T>
          </View>
        </View>
      ) : null;
    } else if (s.key === 'info') {
      content = c.report ? (
        <Collapsible
          label={deviceName(c.report.device)}
          hint={strings.list.details}
          expanded={isOpen('info')}
          onToggle={() => toggle('info')}
          testID="health-collapse-info"
        >
          <DeviceDetails
            device={c.report.device}
            datasetVersion={c.report.datasetVersion}
            profile={c.report.profile}
            libraryVersion={c.report.libraryVersion}
          />
        </Collapsible>
      ) : null;
    } else if (s.key === 'low') {
      const rows = s.items.filter((v) => !c.fixStates[v.key]);
      const active = s.items.filter((v) => c.fixStates[v.key]);
      content = (
        <View style={{ gap: 10 }}>
          {rows.length ? (
            <Group>
              {rows.map((v, i) => {
                const onPress =
                  v.canFix && c.canFix
                    ? () => fire(c.fix(v))
                    : c.stepsFor(v).steps.length
                      ? () => c.sheet.open(v)
                      : undefined;
                const d = (
                  <MinorRow
                    key={v.key}
                    view={v}
                    divider={i > 0}
                    onPress={onPress}
                  />
                );
                return props.renderMinorRow ? (
                  <View key={v.key}>{props.renderMinorRow(v, d)}</View>
                ) : (
                  d
                );
              })}
            </Group>
          ) : null}
          {active.map((v) => card(v))}
        </View>
      );
    } else {
      content = props.renderIssueCard ? (
        <View style={{ gap: 10 }}>{s.items.map((v) => card(v))}</View>
      ) : (
        <Group testID={`health-group-${s.key}`}>
          {s.items.map((v, i) => (
            <View key={v.key}>
              {i > 0 ? <GroupDivider inset={52} /> : null}
              {card(v, true)}
            </View>
          ))}
        </Group>
      );
    }
    return (
      <View
        key={s.key}
        style={{ marginTop: 28 }}
        testID={`health-section-${s.key}`}
      >
        {head}
        {content}
      </View>
    );
  }

  function card(v: HealthItemView, grouped?: boolean) {
    const cardProps: IssueCardProps = {
      view: v,
      grouped,
      fixState: c.fixStates[v.key],
      steps: c.stepsFor(v),
      onFix: c.canFix ? (x) => fire(c.fix(x)) : undefined,
      onShowSteps: (x) => c.sheet.open(x),
      onAttest: c.canFix ? (x, val) => fire(c.attest(x, val)) : undefined,
      onDone: c.canFix ? (x) => fire(c.done(x)) : undefined,
      showSource: props.showSource !== false,
    };
    const d = <IssueCard key={v.key} {...cardProps} />;
    return props.renderIssueCard ? (
      <View key={v.key}>{props.renderIssueCard(v, cardProps, d)}</View>
    ) : (
      d
    );
  }

  function renderFooter() {
    const d = (
      <View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 28 }}>
          <FixButton
            label={strings.footer.share}
            icon="share"
            variant="surface"
            onPress={() => fire(c.share())}
            style={{ flex: 1, alignSelf: 'auto' }}
            testID="health-share"
          />
          {devMode ? (
            <FixButton
              label={strings.footer.dev}
              icon="code"
              variant="surface"
              onPress={c.dev.show}
              style={{ flex: 1, alignSelf: 'auto' }}
              testID="health-dev"
            />
          ) : null}
        </View>
        {props.showPrivacyNote !== false ? (
          <T
            variant="small"
            color={col.textMuted}
            style={{
              textAlign: 'center',
              marginTop: 18,
              paddingHorizontal: 20,
              fontSize: 12,
            }}
          >
            {strings.footer.privacy}
          </T>
        ) : null}
      </View>
    );
    return props.renderFooter ? props.renderFooter(c, d) : d;
  }

  // ---------------- sheets ----------------
  const sv = c.sheet.view;
  const showStepLinks = props.showStepLinks !== false;
  const sheetSteps = sv ? c.stepsFor(sv) : null;
  const maker = c.report?.device.makerName;
  const sheet = (
    <GuidedStepsSheet
      visible={!!sv}
      title={sv ? sv.title : ''}
      subtitle={
        maker && c.report?.device.platform === 'android'
          ? fmt(strings.steps.subtitleMaker, { maker })
          : strings.steps.subtitle
      }
      disclaimer={
        sheetSteps?.writtenFor
          ? fmt(strings.steps.disclaimerRom, { rom: sheetSteps.writtenFor })
          : strings.steps.disclaimer
      }
      steps={sheetSteps?.steps ?? []}
      links={showStepLinks ? sheetSteps?.links : undefined}
      onOpenLink={props.onOpenLink}
      primaryLabel={sv?.canFix && c.canFix ? sv.fixLabel : undefined}
      onPrimary={sv?.canFix && c.canFix ? () => fire(c.fix(sv)) : undefined}
      onDone={sv && c.canFix ? () => fire(c.done(sv)) : undefined}
      onClose={c.sheet.close}
    />
  );
  const devPanel = devMode ? (
    <DevPanel
      visible={c.dev.visible}
      report={c.report}
      onClose={c.dev.hide}
      onShareJson={
        c.report
          ? () => fire(shareJson(c.report as DiagnosisReport, props))
          : undefined
      }
    />
  ) : null;

  // ---------------- frame + safe area ----------------
  const edges =
    props.safeAreaEdges ?? (showHeader ? ['top', 'bottom'] : ['bottom']);
  const ins = props.insets;
  const SafeArea = !ins ? getSafeArea() : null;
  const androidTop =
    !ins && !SafeArea && Platform.OS === 'android' && edges.includes('top')
      ? (StatusBar.currentHeight ?? 0)
      : 0;
  const pad: ViewStyle = ins
    ? {
        paddingTop: edges.includes('top') ? (ins.top ?? 0) : 0,
        paddingBottom: edges.includes('bottom') ? (ins.bottom ?? 0) : 0,
        paddingLeft: edges.includes('left') ? (ins.left ?? 0) : 0,
        paddingRight: edges.includes('right') ? (ins.right ?? 0) : 0,
      }
    : { paddingTop: androidTop };

  const scroll = (
    <ScrollView
      testID="health-scroll"
      style={{ flex: 1 }}
      contentContainerStyle={[
        {
          paddingHorizontal: sp.screen,
          paddingTop: theme.look === 'ios' ? 6 : 8,
          paddingBottom: 40,
        },
        props.contentContainerStyle,
      ]}
      refreshControl={
        props.pullToRefresh !== false && c.canFix ? (
          <RefreshControl
            refreshing={c.checking}
            onRefresh={() => fire(c.refresh())}
            tintColor={col.accent}
            colors={[col.accent]}
            progressBackgroundColor={col.surface}
          />
        ) : undefined
      }
    >
      {props.ListHeaderComponent}
      {body}
      {props.ListFooterComponent}
    </ScrollView>
  );

  const inner = (
    <>
      {header}
      {scroll}
      {sheet}
      {devPanel}
    </>
  );
  const rootStyle: StyleProp<ViewStyle> = [
    { flex: 1, backgroundColor: col.bg },
    // Forced direction: lay out the whole subtree RTL/LTR (Yoga `direction`).
    // Without the prop, the app's I18nManager setting applies as usual.
    props.rtl !== undefined ? { direction: props.rtl ? 'rtl' : 'ltr' } : null,
    pad,
    props.style,
  ];
  return SafeArea ? (
    <SafeArea.SafeAreaView edges={edges} style={rootStyle}>
      <View
        testID={props.testID ?? 'notification-health-screen'}
        style={{ flex: 1 }}
      >
        {inner}
      </View>
    </SafeArea.SafeAreaView>
  ) : (
    <View
      testID={props.testID ?? 'notification-health-screen'}
      style={rootStyle}
    >
      {inner}
    </View>
  );
}

async function shareJson(
  report: DiagnosisReport,
  props: NotificationHealthScreenProps
) {
  const text = JSON.stringify(report, null, 2);
  if (props.onShareReport) {
    props.onShareReport(report, text);
    return;
  }
  await Share.share({ message: text }).catch(() => undefined);
}
