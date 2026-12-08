import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import type { DeviceInfo } from '../contract';
import type { HealthItemView } from './adapter';
import { deviceName } from './adapter';
import { useHealthUI } from './context';
import { Icon, SevGlyph, T, iconForItem } from './primitives';
import type { IconName } from './primitives';
import type { SectionKey } from './strings';
import { fmt } from './strings';
import type { ToneKey } from './theme';
import { tone } from './theme';

const SECTION_TONE: Record<SectionKey, ToneKey> = {
  critical: 'critical',
  high: 'high',
  medium: 'medium',
  low: 'low',
  unknown: 'unknown',
  ok: 'ok',
  info: 'info',
  notApplicable: 'info',
};

export interface SectionHeaderProps {
  sectionKey: SectionKey;
  title: string;
  count?: number;
  style?: StyleProp<ViewStyle>;
}

/** Glyph (shape + colour) + label + count. Severity is never colour-only. */
export function SectionHeader({
  sectionKey,
  title,
  count,
  style,
}: SectionHeaderProps) {
  const { theme } = useHealthUI();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={count !== undefined ? `${title}, ${count}` : title}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 4,
          paddingBottom: 8,
        },
        style,
      ]}
    >
      <SevGlyph kind={SECTION_TONE[sectionKey]} size={14} />
      <T variant="section" color={theme.colors.text} style={{ flex: 1 }}>
        {title}
      </T>
      {count !== undefined ? (
        <T variant="section" color={theme.colors.textMuted}>
          {count}
        </T>
      ) : null}
    </View>
  );
}

/** Hairline between rows of a group, inset to the text column. */
export function GroupDivider({ inset = 0 }: { inset?: number }) {
  const { theme } = useHealthUI();
  return (
    <View
      style={{
        height: 1,
        marginStart: inset,
        backgroundColor: theme.colors.border,
      }}
    />
  );
}

/** Grouped list container (iOS inset-grouped / Material list surface). */
export function Group({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { theme } = useHealthUI();
  const c = theme.colors;
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: c.surface,
          borderRadius: theme.radii.group,
          overflow: 'hidden',
        },
        theme.shadow && theme.scheme === 'light'
          ? {
              shadowColor: '#141B2D',
              shadowOpacity: 0.05,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 1,
            }
          : { borderWidth: 1, borderColor: c.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export interface ListRowProps {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  /** Draw the inset divider above this row. */
  divider?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

export function ListRow({
  icon,
  title,
  subtitle,
  trailing,
  onPress,
  divider,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: ListRowProps) {
  const { theme } = useHealthUI();
  const c = theme.colors;
  const content = (
    <>
      {divider ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            start: icon ? 50 : 16,
            end: 0,
            height: 1,
            backgroundColor: c.border,
          }}
        />
      ) : null}
      {icon}
      <View style={{ flex: 1 }}>
        <T variant="row">{title}</T>
        {subtitle ? (
          <T variant="caption" color={c.textMuted} style={{ marginTop: 1 }}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {trailing}
    </>
  );
  const base: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 52,
  };
  if (!onPress) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityLabel={
          accessibilityLabel ?? (subtitle ? `${title}. ${subtitle}` : title)
        }
        style={base}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? (subtitle ? `${title}. ${subtitle}` : title)
      }
      accessibilityHint={accessibilityHint}
      android_ripple={
        theme.look === 'android' ? { color: c.surfaceMuted } : undefined
      }
      style={({ pressed }) => [
        base,
        theme.look === 'ios' && pressed
          ? { backgroundColor: c.surfaceMuted }
          : null,
      ]}
    >
      {content}
    </Pressable>
  );
}

/** Compact row for low-severity items ("Small things"). */
export function MinorRow({
  view,
  divider,
  onPress,
}: {
  view: HealthItemView;
  divider?: boolean;
  onPress?: () => void;
}) {
  const { theme } = useHealthUI();
  const t = tone(theme, view.tone);
  return (
    <ListRow
      testID={`health-row-${view.key}`}
      divider={divider}
      icon={<Icon name={iconForItem(view.item.id)} color={t.fg} size={22} />}
      title={view.title}
      subtitle={view.detail}
      onPress={onPress}
      trailing={
        onPress ? (
          <Icon
            name="chev"
            size={18}
            color={theme.colors.textFaint}
            strokeWidth={2}
            flipRtl
          />
        ) : null
      }
    />
  );
}

/** A passed check shows the "on" form of its icon (bell, not bell-off). */
function passedIcon(id: string): IconName {
  const n = iconForItem(id);
  return n === 'bellOff' ? 'bell' : n;
}

/** Row for a passed check. */
export function PassedRow({
  view,
  divider,
}: {
  view: HealthItemView;
  divider?: boolean;
}) {
  const { theme, strings } = useHealthUI();
  const c = theme.colors;
  return (
    <ListRow
      testID={`health-passed-${view.key}`}
      divider={divider}
      icon={
        <Icon name={passedIcon(view.item.id)} color={c.textMuted} size={22} />
      }
      title={view.okTitle}
      subtitle={view.attestedOk ? strings.source.userAttested : undefined}
      trailing={<Icon name="check" size={18} color={c.ok} strokeWidth={2.4} />}
    />
  );
}

export interface CollapsibleProps {
  label: string;
  expanded: boolean;
  onToggle: () => void;
  /** Right-side hint ("Show" / "Details"). */
  hint?: string;
  children?: ReactNode;
  testID?: string;
}

export function Collapsible({
  label,
  expanded,
  onToggle,
  hint,
  children,
  testID,
}: CollapsibleProps) {
  const { theme, strings } = useHealthUI();
  const c = theme.colors;
  return (
    <Group testID={testID}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={label}
        android_ripple={
          theme.look === 'android' ? { color: c.surfaceMuted } : undefined
        }
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingVertical: 14,
          paddingHorizontal: 16,
          minHeight: 52,
        }}
      >
        <T variant="row" style={{ flex: 1 }}>
          {label}
        </T>
        <T variant="caption" color={c.textMuted}>
          {expanded ? strings.list.hide : (hint ?? strings.list.show)}
        </T>
        <Icon
          name="chevDown"
          size={18}
          color={c.textFaint}
          strokeWidth={2}
          style={expanded ? { transform: [{ rotate: '180deg' }] } : undefined}
        />
      </Pressable>
      {expanded ? children : null}
    </Group>
  );
}

/** Key/value device facts for the "About this phone" section. */
export function DeviceDetails({
  device,
  datasetVersion,
  profile,
  libraryVersion,
}: {
  device: DeviceInfo;
  datasetVersion?: string;
  profile?: string | null;
  libraryVersion?: string;
}) {
  const { theme, strings } = useHealthUI();
  const c = theme.colors;
  const rows: [string, string][] = [
    [strings.device.phone, `${deviceName(device)} (${device.model})`],
    [
      strings.device.os,
      device.platform === 'ios'
        ? `iOS ${device.osVersion}`
        : `Android ${device.osVersion}${device.sdkInt ? ` (API ${device.sdkInt})` : ''}`,
    ],
  ];
  if (device.platform === 'android' && device.romName) {
    rows.push([
      strings.device.skin,
      `${device.romName} ${device.romVersion}`.trim(),
    ]);
  }
  if (datasetVersion && device.platform === 'android') {
    rows.push([
      strings.device.dataset,
      `android-oem-settings ${datasetVersion}`,
    ]);
  }
  if (profile) {
    rows.push([strings.device.profile, profile]);
  }
  if (libraryVersion) {
    rows.push([
      strings.device.library,
      `react-native-push-doctor ${libraryVersion}`,
    ]);
  }
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 6 }}>
      {rows.map(([k, v]) => (
        <View
          key={k}
          accessible
          accessibilityLabel={`${k}: ${v}`}
          style={{ flexDirection: 'row', gap: 14 }}
        >
          <T variant="caption" color={c.textMuted} style={{ width: 112 }}>
            {k}
          </T>
          <T variant="caption" weight="500" style={{ flex: 1 }} selectable>
            {v}
          </T>
        </View>
      ))}
    </View>
  );
}

export function passedLabel(count: number, template: string): string {
  return fmt(template, { count });
}
