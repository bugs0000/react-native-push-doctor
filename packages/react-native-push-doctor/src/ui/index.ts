/**
 * react-native-push-doctor/ui
 *
 * Premium, themeable "notification health" screen and its building blocks.
 * Plain React Native; react-native-svg and react-native-safe-area-context
 * are optional and detected at runtime.
 *
 *   import { NotificationHealthScreen } from 'react-native-push-doctor/ui';
 *   <NotificationHealthScreen appName="Chat" profile="chat" channels={['messages']} />
 */
export { NotificationHealthScreen } from './NotificationHealthScreen';
export type {
  NotificationHealthScreenProps,
  Insets,
} from './NotificationHealthScreen';

export { useHealthScreen } from './useHealthScreen';
export type {
  HealthScreenController,
  UseHealthScreenOptions,
} from './useHealthScreen';

export { HealthSummary, ringColors } from './HealthSummary';
export type { HealthSummaryProps } from './HealthSummary';
export { IssueCard } from './IssueCard';
export type { IssueCardProps } from './IssueCard';
export { FixButton } from './FixButton';
export type { FixButtonProps, FixButtonVariant } from './FixButton';
export { GuidedSteps, GuidedStepsSheet } from './GuidedSteps';
export type { GuidedStepsProps, GuidedStepsSheetProps } from './GuidedSteps';
export { ScoreRing, arcPath, segmentAngles } from './ScoreRing';
export type { ScoreRingProps } from './ScoreRing';
export { StepIllustration } from './illustrations';
export { DevPanel } from './DevPanel';
export type { DevPanelProps } from './DevPanel';
export {
  SectionHeader,
  Group,
  GroupDivider,
  ListRow,
  MinorRow,
  PassedRow,
  Collapsible,
  DeviceDetails,
} from './Sections';
export { Icon, SevGlyph, T, ICONS, iconForItem } from './primitives';
export type { IconName, IconProps, TProps } from './primitives';

export { HealthUIProvider, useHealthUI } from './context';
export type { HealthUIContextValue, HealthUIProviderProps } from './context';

export {
  createHealthTheme,
  lightTheme,
  darkTheme,
  LIGHT_COLORS,
  DARK_COLORS,
  tone,
  mix,
  contrast,
} from './theme';
export type {
  HealthTheme,
  HealthColors,
  HealthRadii,
  HealthSpacing,
  HealthTypography,
  CreateThemeOptions,
  ColorSchemeName,
  PlatformLook,
  DeepPartial,
  ToneKey,
} from './theme';

export { EN, EN_ITEMS, mergeStrings, fmt } from './strings';
export type { HealthStrings, ItemCopy, SectionKey } from './strings';

export {
  STEP_TEMPLATES,
  ITEM_PURPOSE,
  MAKER_ALIASES,
  resolveSteps,
  parseBold,
  purposeOf,
} from './steps';
export type { GuidedStep, StepArt, StepTemplate, ResolvedSteps } from './steps';

export {
  buildView,
  summaryText,
  groupOf,
  copyFor,
  deviceName,
  deviceOs,
  DEFAULT_SECTION_ORDER,
} from './adapter';
export type {
  HealthView,
  HealthItemView,
  HealthSection,
  ItemGroup,
  Verdict,
} from './adapter';

export { formatReportText, shareReport } from './report';
export type { FixPhase, FixUiState } from './types';
