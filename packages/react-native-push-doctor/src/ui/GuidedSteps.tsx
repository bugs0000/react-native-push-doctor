import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useHealthUI } from './context';
import { FixButton } from './FixButton';
import { StepIllustration } from './illustrations';
import { T } from './primitives';
import { fire } from './fire';
import type { GuidedStep, StepLink } from './steps';
import { parseBold } from './steps';
import { fmt } from './strings';

export interface GuidedStepsProps {
  steps: readonly GuidedStep[];
  /** inline = numbered list (inside a card); illustrated = picture per step. */
  variant?: 'inline' | 'illustrated';
  /** Max illustrated columns (default 3). */
  columns?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function StepText({ text }: { text: string }) {
  const { appName, theme } = useHealthUI();
  const parts = parseBold(fmt(text, { app: appName }));
  return (
    <T
      variant="caption"
      style={{ fontSize: 14, lineHeight: 19, flexShrink: 1 }}
    >
      {parts.map((p, i) => (
        <T
          key={i}
          variant="caption"
          weight={p.bold ? (theme.look === 'ios' ? '600' : '700') : undefined}
          style={{ fontSize: 14, lineHeight: 19 }}
        >
          {p.text}
        </T>
      ))}
    </T>
  );
}

/** Numbered steps, optionally with a vector illustration per step. */
export function GuidedSteps({
  steps,
  variant = 'inline',
  columns = 3,
  style,
  testID = 'health-guided-steps',
}: GuidedStepsProps) {
  const { theme, strings } = useHealthUI();
  const { width } = useWindowDimensions();
  const c = theme.colors;
  const total = steps.length;

  if (variant === 'illustrated') {
    const cols = Math.max(
      1,
      Math.min(columns, total, width < 360 ? 2 : columns)
    );
    return (
      <View
        testID={testID}
        accessibilityRole="list"
        style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, style]}
      >
        {steps.map((s, i) => (
          <View
            key={i}
            accessible
            accessibilityLabel={`${fmt(strings.steps.a11yStep, { n: i + 1, total })}. ${s.text.replace(/\*\*/g, '')}`}
            style={{ flexBasis: `${100 / cols - 4}%`, flexGrow: 1 }}
          >
            <View style={{ aspectRatio: 104 / 150, width: '100%' }}>
              <IllustrationFill art={s.art} />
            </View>
            <View
              style={{
                flexDirection: 'row',
                gap: 8,
                marginTop: 10,
                alignItems: 'flex-start',
              }}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: c.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T
                  variant="small"
                  weight="600"
                  color={c.onAccent}
                  allowFontScaling={false}
                >
                  {i + 1}
                </T>
              </View>
              <StepText text={s.text} />
            </View>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View testID={testID} accessibilityRole="list" style={[{ gap: 12 }, style]}>
      {steps.map((s, i) => (
        <View
          key={i}
          accessible
          accessibilityLabel={`${fmt(strings.steps.a11yStep, { n: i + 1, total })}. ${s.text.replace(/\*\*/g, '')}`}
          style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}
        >
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 12,
              backgroundColor: c.surfaceMuted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T variant="small" weight="600" allowFontScaling={false}>
              {i + 1}
            </T>
          </View>
          <StepText text={s.text} />
        </View>
      ))}
    </View>
  );
}

/** Illustration that fills its parent's width. */
function IllustrationFill({ art }: { art: GuidedStep['art'] }) {
  const { width } = useWindowDimensions();
  // Parent tile is roughly a third of the sheet; measure-free estimate keeps it static.
  const w = Math.min(140, Math.max(84, (width - 60) / 3));
  return (
    <View style={{ alignItems: 'center' }}>
      <StepIllustration art={art} width={w} />
    </View>
  );
}

export interface GuidedStepsSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  disclaimer?: string;
  steps: readonly GuidedStep[];
  /** "More help" links shown under the steps (maker pages on dontkillmyapp.com). */
  links?: readonly StepLink[];
  /** Open a help link. Default: `Linking.openURL`. */
  onOpenLink?: (url: string) => void;
  /** Primary action ("Open battery settings"). Omit when nothing can open. */
  primaryLabel?: string;
  onPrimary?: () => void;
  /** "I did it": usually re-checks. */
  onDone?: () => void;
  onClose: () => void;
  testID?: string;
}

/** Bottom sheet with illustrated steps (Modal; no navigation dependency). */
export function GuidedStepsSheet(props: GuidedStepsSheetProps) {
  const { theme, strings, reduceMotion } = useHealthUI();
  const c = theme.colors;
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType={reduceMotion ? 'fade' : 'slide'}
      onRequestClose={props.onClose}
      statusBarTranslucent
      testID={props.testID ?? 'health-steps-sheet'}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.steps.close}
          onPress={props.onClose}
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: c.scrim,
          }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: theme.radii.sheet,
            borderTopRightRadius: theme.radii.sheet,
            maxHeight: '92%',
          }}
        >
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 10,
              paddingBottom: 30,
            }}
          >
            <View
              style={{
                width: 36,
                height: 5,
                borderRadius: 3,
                backgroundColor: c.border,
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <T variant="sheetTitle" accessibilityRole="header">
              {props.title}
            </T>
            {props.subtitle ? (
              <T
                variant="caption"
                color={c.textMuted}
                style={{ marginTop: 6, fontSize: 14, lineHeight: 19 }}
              >
                {props.subtitle}
              </T>
            ) : null}
            <GuidedSteps
              steps={props.steps}
              variant="illustrated"
              style={{ marginTop: 20 }}
            />
            {props.disclaimer ? (
              <View
                style={{
                  marginTop: 18,
                  padding: 12,
                  paddingHorizontal: 14,
                  borderRadius: theme.radii.group,
                  backgroundColor: c.surfaceMuted,
                }}
              >
                <T variant="caption" color={c.textMuted}>
                  {props.disclaimer}
                </T>
              </View>
            ) : null}
            {props.links && props.links.length ? (
              <View style={{ marginTop: 14 }} testID="health-steps-links">
                <T
                  variant="caption"
                  color={c.textMuted}
                  accessibilityRole="header"
                  style={{ marginBottom: 2 }}
                >
                  {strings.steps.moreHelp}
                </T>
                {props.links.map((l) => (
                  <Pressable
                    key={l.url}
                    accessibilityRole="link"
                    accessibilityLabel={l.title}
                    accessibilityHint={strings.steps.a11yOpensBrowser}
                    onPress={() =>
                      props.onOpenLink
                        ? props.onOpenLink(l.url)
                        : fire(Linking.openURL(l.url))
                    }
                    style={{ minHeight: 44, justifyContent: 'center' }}
                  >
                    <T
                      variant="body"
                      color={c.accentText}
                      style={{ fontSize: 15 }}
                    >
                      {l.title}
                    </T>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <View style={{ gap: 8, marginTop: 18 }}>
              {props.primaryLabel && props.onPrimary ? (
                <FixButton
                  label={props.primaryLabel}
                  onPress={props.onPrimary}
                  block
                  style={{ minHeight: 50 }}
                  testID="health-steps-primary"
                />
              ) : null}
              {props.onDone ? (
                <FixButton
                  label={strings.fix.didIt}
                  variant="ghost"
                  onPress={props.onDone}
                  block
                  testID="health-steps-done"
                />
              ) : null}
              {!props.onDone && !props.onPrimary ? (
                <FixButton
                  label={strings.steps.close}
                  variant="tonal"
                  onPress={props.onClose}
                  block
                />
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
