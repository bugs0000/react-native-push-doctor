import type { ReactNode } from 'react';
import { ActivityIndicator, View, useWindowDimensions } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import type { HealthItemView } from './adapter';
import { useHealthUI } from './context';
import { FixButton } from './FixButton';
import { GuidedSteps } from './GuidedSteps';
import { Icon, SevGlyph, T, iconForItem } from './primitives';
import type { ResolvedSteps } from './steps';
import { fmt } from './strings';
import { tone } from './theme';
import type { FixUiState } from './types';

export interface IssueCardProps {
  view: HealthItemView;
  fixState?: FixUiState;
  steps?: ResolvedSteps;
  onFix?: (view: HealthItemView) => void;
  /** Open the illustrated steps sheet. */
  onShowSteps?: (view: HealthItemView) => void;
  /** User answered for an unknown item (true = setting is right). */
  onAttest?: (view: HealthItemView, value: boolean) => void;
  /** "I did it" after manual steps: re-check. */
  onDone?: (view: HealthItemView) => void;
  /** Show the "Checked by the system" line (default true). */
  showSource?: boolean;
  /** Replace the action area entirely. */
  renderActions?: (view: HealthItemView, defaults: ReactNode) => ReactNode;
  /**
   * Render as a row inside a `Group` (no own surface, border or radius).
   * The drop-in screen sets this; standalone cards keep their surface.
   */
  grouped?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** One problem / unknown item, with its one-tap fix and live fix state. */
export function IssueCard({
  view,
  fixState,
  steps,
  onFix,
  onShowSteps,
  onAttest,
  onDone,
  showSource = true,
  renderActions,
  grouped,
  style,
  testID,
}: IssueCardProps) {
  const { theme, strings, appName } = useHealthUI();
  const { fontScale } = useWindowDimensions();
  const c = theme.colors;
  const t = tone(theme, view.tone);
  const phase = fixState?.phase;
  const fixed = phase === 'fixed';
  const indent = fontScale > 1.35 ? 0 : 36;
  const hasSteps = !!steps && steps.steps.length > 0;
  const isUnknown = view.group === 'unknown';
  const flagOff = view.item.fix?.unavailableReason === 'restricted-flag-off';

  const sourceDot: Record<string, string> = {
    certain: c.textMuted,
    likely: c.textMuted,
    heuristic: c.medium,
    userAttested: c.unknown,
    probe: c.textMuted,
    unknown: c.unknown,
    dataset: c.textMuted,
  };

  const stateLine = (
    kind: 'busy' | 'ok' | 'warn',
    bold: string,
    rest?: string,
    id?: string
  ) => (
    <View
      testID={id}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 14,
        marginStart: indent,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: theme.radii.icon,
        backgroundColor:
          kind === 'ok'
            ? c.okSoft
            : kind === 'warn'
              ? c.highSoft
              : c.surfaceMuted,
      }}
    >
      {kind === 'busy' ? (
        <ActivityIndicator size="small" color={c.accent} />
      ) : kind === 'ok' ? (
        <Icon name="check" size={20} color={c.okText} strokeWidth={2.4} />
      ) : (
        <SevGlyph kind="high" />
      )}
      <T
        variant="caption"
        color={kind === 'ok' ? c.okText : kind === 'warn' ? c.highText : c.text}
        style={{ flex: 1, fontSize: 14, lineHeight: 19 }}
      >
        <T
          variant="caption"
          weight="600"
          color={
            kind === 'ok' ? c.okText : kind === 'warn' ? c.highText : c.text
          }
          style={{ fontSize: 14, lineHeight: 19 }}
        >
          {bold}
        </T>
        {rest ? ` ${rest}` : ''}
      </T>
    </View>
  );

  const inlineSteps = hasSteps ? (
    <GuidedSteps
      steps={steps.steps}
      style={{ marginTop: 14, marginStart: indent }}
    />
  ) : null;
  const row = (children: ReactNode) => (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        marginTop: 14,
        marginStart: indent,
      }}
    >
      {children}
    </View>
  );

  let actions: ReactNode = null;
  switch (phase) {
    case 'opening':
      actions = stateLine(
        'busy',
        strings.fix.opening,
        undefined,
        'health-fix-opening'
      );
      break;
    case 'away':
      actions = stateLine(
        'busy',
        strings.fix.away,
        undefined,
        'health-fix-away'
      );
      break;
    case 'checking':
      actions = stateLine(
        'busy',
        strings.fix.checking,
        strings.fix.checkingTail,
        'health-fix-checking'
      );
      break;
    case 'fixed':
      actions = stateLine(
        'ok',
        strings.fix.fixed,
        `${view.okTitle}.`,
        'health-fix-fixed'
      );
      break;
    case 'still':
      actions = (
        <>
          {stateLine(
            'warn',
            strings.fix.still,
            hasSteps ? strings.fix.stillTail : undefined,
            'health-fix-still'
          )}
          {inlineSteps}
          {row(
            <>
              {view.canFix && onFix ? (
                <FixButton
                  label={strings.fix.openSettings}
                  onPress={() => onFix(view)}
                />
              ) : null}
              {onDone ? (
                <FixButton
                  label={strings.fix.didIt}
                  variant="ghost"
                  onPress={() => onDone(view)}
                />
              ) : null}
            </>
          )}
        </>
      );
      break;
    case 'ask':
      actions = (
        <View
          testID="health-fix-ask"
          accessibilityLiveRegion="polite"
          style={{
            marginTop: 14,
            marginStart: indent,
            padding: 14,
            borderRadius: theme.radii.icon,
            backgroundColor: c.unknownSoft,
          }}
        >
          <T variant="body" weight="600">
            {strings.fix.askTitle}
          </T>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 8,
              marginTop: 12,
            }}
          >
            <FixButton
              label={strings.fix.askYes}
              onPress={() => onAttest?.(view, true)}
              testID="health-attest-yes"
            />
            <FixButton
              label={strings.fix.askNo}
              variant="tonal"
              onPress={() => onAttest?.(view, false)}
              testID="health-attest-no"
            />
          </View>
        </View>
      );
      break;
    case 'manual':
    case 'failed':
      actions = (
        <>
          <T
            variant="caption"
            color={c.textMuted}
            style={{ marginTop: 12, marginStart: indent }}
          >
            {phase === 'failed' ? strings.fix.failed : strings.fix.noScreen}
          </T>
          {inlineSteps}
          {row(
            <>
              {phase === 'failed' && view.canFix && onFix ? (
                <FixButton
                  label={strings.fix.tryAgain}
                  onPress={() => onFix(view)}
                />
              ) : null}
              {onDone ? (
                <FixButton
                  label={strings.fix.didIt}
                  variant={phase === 'failed' ? 'ghost' : 'tonal'}
                  onPress={() => onDone(view)}
                />
              ) : null}
            </>
          )}
        </>
      );
      break;
    default: {
      const btns: ReactNode[] = [];
      if (view.canFix && onFix) {
        btns.push(
          <FixButton
            key="fix"
            label={view.fixLabel}
            accessibilityLabel={`${view.fixLabel}: ${view.title}`}
            onPress={() => onFix(view)}
            testID={`health-fix-${view.key}`}
          />
        );
      }
      if (isUnknown && onAttest) {
        btns.push(
          <FixButton
            key="attest"
            label={view.attestLabel}
            variant="tonal"
            onPress={() => onAttest(view, true)}
            testID={`health-attest-${view.key}`}
          />
        );
      }
      if (hasSteps && onShowSteps) {
        btns.push(
          <FixButton
            key="how"
            label={strings.fix.showHow}
            variant={view.canFix ? 'ghost' : 'tonal'}
            onPress={() => onShowSteps(view)}
            testID={`health-how-${view.key}`}
          />
        );
      }
      actions = (
        <>
          {btns.length ? row(btns) : null}
          {flagOff ? (
            <T
              variant="caption"
              color={c.textMuted}
              style={{ marginTop: 12, marginStart: indent }}
            >
              {strings.fix.needsFlag}
            </T>
          ) : !btns.length ? (
            <T
              variant="caption"
              color={c.textMuted}
              style={{ marginTop: 12, marginStart: indent }}
            >
              {fmt(strings.fix.noSetting, { app: appName })}
            </T>
          ) : null}
        </>
      );
    }
  }

  const critical = view.group === 'critical' && !fixed;
  const surface: ViewStyle = grouped
    ? { paddingHorizontal: 16, paddingVertical: 16 }
    : {
        backgroundColor: c.surface,
        borderRadius: theme.radii.card,
        padding: 16,
        borderWidth: 1,
        borderColor: critical ? c.criticalLine : c.border,
      };
  const elevation: ViewStyle | null =
    !grouped && theme.shadow && theme.scheme === 'light'
      ? {
          borderWidth: critical ? 1.5 : 0,
          shadowColor: '#141B2D',
          shadowOpacity: 0.06,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
          elevation: 2,
        }
      : null;
  return (
    <View
      testID={testID ?? `health-card-${view.key}`}
      style={[surface, elevation, style]}
    >
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View
          style={{
            width: 24,
            height: 21,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {fixed ? (
            <SevGlyph kind="ok" size={18} />
          ) : (
            <Icon
              name={iconForItem(view.item.id)}
              size={22}
              color={t.fg}
              strokeWidth={1.8}
            />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T
            variant="cardTitle"
            accessibilityRole="header"
            accessibilityLabel={`${strings.sections[view.group]}: ${view.title}`}
          >
            {view.title}
          </T>
          <T variant="body" color={c.textMuted} style={{ marginTop: 3 }}>
            {view.detail}
          </T>
          {showSource ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginTop: 8,
              }}
            >
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: sourceDot[view.sourceLabel] ?? c.info,
                }}
              />
              <T variant="small" color={c.textMuted}>
                {strings.source[view.sourceLabel]}
              </T>
            </View>
          ) : null}
        </View>
      </View>
      {renderActions ? renderActions(view, actions) : actions}
    </View>
  );
}
