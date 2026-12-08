# Notification health screen (`react-native-push-doctor/ui`)

> Image paths below are relative to the repository root (`design/`).

A drop-in screen that tells your users, in plain words, **why notifications from your app are not arriving on their phone, and fixes it in one tap.** It runs the same `diagnose()` as the headless API, groups what it finds by how badly it hurts delivery, opens the exact settings screen for that phone maker, and checks again when the user comes back from Settings.

![The notification health screen: Android light theme, iOS dark theme, and a real screenshot from a Samsung Galaxy A22 on Android 13](design/overview-rn.png)

The right-hand screen above is a real screenshot of the example app on a Samsung Galaxy A22 (Android 13, One UI 5.1;
full captures: [top](design/a22/health-dark-1.png), [scrolled](design/a22/health-dark-2.png)). The other screenshots are the shipped components from `src/ui`, rendered
through react-native-web from sample reports, so the device names in them are sample data. The design mock they were
built from is `design/health-screen.html`.

| Problems found (Android) | Fixing (Android, dark) | Guided steps (iOS, dark) | All good (iOS) | Developer view |
|---|---|---|---|---|
| ![Problems found](design/screens/android-light-problems.png) | ![Fixing](design/screens/android-dark-fixing.png) | ![Guided steps](design/screens/ios-dark-steps.png) | ![All good](design/screens/ios-light-good.png) | ![Developer view](design/screens/android-dark-dev.png) |

## Quick start

```tsx
import { NotificationHealthScreen } from 'react-native-push-doctor/ui';

export function NotificationHealth() {
  return <NotificationHealthScreen appName="Chat" profile="chat" channels={['messages']} />;
}
```

That's it. No navigation, animation or SVG library is required:

| Optional package | With it | Without it |
|---|---|---|
| `react-native-svg` | Segmented score ring, vector icons and severity glyphs | Segment bar and text glyphs (same meaning, still accessible) |
| `react-native-safe-area-context` | Uses its `SafeAreaView` | Pass `insets`, or the screen pads the Android status bar |

## What the user sees

- **A verdict, not a number.** "Messages may not arrive", "Some messages may arrive late", "Notifications are set up well" or "Everything checks out". The noun follows your profile (messages, calls, alarms, order updates, reminders).
- **A segmented ring:** one segment per check, coloured by result. The centre shows how many things to fix (or the 0-100 score with `summaryValue="score"`).
- **Problems grouped by impact:** "Blocks notifications", "Often drops notifications", "Can delay notifications", "Only you can check these", "Small things". Every group has a distinct shape as well as a colour.
- **One-tap fixes.** Each card has one main button ("Set to Unrestricted", "Turn on", "Open sleeping apps"). `fix()` tries the maker's own screen first, then AOSP, then App info.
- **Live re-check.** While the user is in Settings the card says so. When they come back it says "Checking again", then "Fixed", "Not changed yet" (with steps), or asks "Did you change it?" for settings apps cannot read.
- **Never a fake "all good".** If nothing could be checked (Expo Go, web, native part not linked) the screen says "Couldn't check this phone", not "Everything checks out".
- **Honest about what apps can't read.** Autostart, sleeping apps and similar OEM settings are never shown as "OK". The user confirms them once, and the screen labels them "You confirmed this".
- **Guided steps per phone maker**, taken from the sourced `android-oem-settings` guidance (CC BY 4.0, 29 makers) with "More help" links to the maker's dontkillmyapp.com page; stock-Android and iOS wording built in. Vector step illustrations; shown when no screen can open directly or when a fix didn't take.
- **Each channel by name:** two switched-off channels read "“Messages” notifications are switched off" and "“Calls” notifications are switched off".
- **Share report:** a readable summary plus full JSON through the share sheet, ready for a support ticket.
- **Developer view** (on in `__DEV__`): raw evidence, source API, fix path and severity before and after profile re-ranking for every check.

## Options

Every part has a sensible default and an override.

| Prop | Default | What it does |
|---|---|---|
| `appName` | `'this app'` | Used in copy: "Battery setting stops **Chat** in the background" |
| `profile`, `channels`, `include`, `exclude`, `probes`, ... | | Passed to `diagnose()` (all `DiagnoseOptions`) |
| `diagnosis` | built-in `useDiagnosis()` | Bring your own data source (tests, custom runner) |
| `report` | | Read-only mode: show a report (e.g. uploaded by a user to support) |
| `controller` | | Full control: pass your own `useHealthScreen()` result |
| `colorScheme` | `'auto'` | `'light'`, `'dark'` or follow the system |
| `look` | running platform | `'android'` (Material) or `'ios'` |
| `accent` | `#3049D1` / `#8EA1FF` | One brand colour; tints and readable text colours are derived |
| `themeOverrides` / `theme` | | Deep-partial token overrides, or a full theme (or `(scheme) => theme`) |
| `strings` | English | Deep-partial copy overrides or a full language pack |
| `stepTemplates` / `stepsFor` | dataset + built-in | Add/translate steps (`'<maker>:<purpose>'` keys beat the dataset), or replace steps per item |
| `showStepLinks`, `onOpenLink` | `true`, `Linking.openURL` | "More help" links in the steps sheet; open them in your own in-app browser |
| `rtl` | `I18nManager.isRTL` | Force direction; the whole layout and directional icons mirror |
| `reduceMotion` | system setting | Force motion on/off |
| `useSvg` | `true` if installed | Turn the SVG ring/icons off |
| `showHeader`, `title`, `onBack`, `headerRight` | header on | Turn the built-in header off inside a navigator |
| `summaryValue` | `'count'` | Ring centre: things to fix, or `'score'` |
| `showProfile`, `showSource`, `showFooter`, `showPrivacyNote` | `true` | Hide parts |
| `showNotApplicable` | `false` | Show checks that don't apply to this app |
| `collapsedSections` | `['ok', 'info', 'notApplicable']` | "Passed" opens by itself when nothing needs fixing |
| `devMode` | `__DEV__` | Developer view button and panel |
| `pullToRefresh` | `true` | Pull to check again |
| `insets`, `safeAreaEdges` | auto | Safe areas without forcing a dependency |
| `hideItem`, `sortItems`, `sectionOrder` | | Filter and order items and sections |
| `fixedHoldMs` | `2600` | How long "Fixed" stays on the card before it moves to Passed |
| `onFixResult`, `onFixError`, `onAttest`, `onShareReport` | | Analytics hooks and a custom share action |

### Slots

Replace any part and keep the rest. Each `render*` receives the default element so you can wrap it instead of rebuilding it.

`renderHeader`, `renderSummary`, `renderSectionHeader`, `renderIssueCard`, `renderMinorRow`, `renderPassedRow`, `renderFooter`, `renderLoading`, `renderError`, `renderEmpty`, plus `ListHeaderComponent` / `ListFooterComponent`.

```tsx
<NotificationHealthScreen
  appName="Chat"
  renderIssueCard={(view, props, defaults) =>
    view.item.id === 'oem.autostart' ? <MyAutostartExplainer {...props} /> : defaults
  }
/>
```

### Theming

```tsx
import { createHealthTheme } from 'react-native-push-doctor/ui';

const theme = (scheme: 'light' | 'dark') =>
  createHealthTheme({ scheme, accent: '#E5484D', overrides: { radii: { card: 12 }, shadow: false } });

<NotificationHealthScreen theme={theme} />;
```

Tokens: `colors` (surfaces, text, accent, and a strong + soft colour per severity), `radii`, `spacing`, `typography` (system fonts by default, a `maxFontSizeMultiplier` cap for Dynamic Type), `ring`, `shadow`. Default text colours pass WCAG AA on their surfaces (unit tested), and `accent` derives button-text and link colours that also pass.

### Translations

```tsx
import { NotificationHealthScreen, type HealthStrings, type DeepPartial } from 'react-native-push-doctor/ui';

const de: DeepPartial<HealthStrings> = {
  locale: 'de',
  title: 'Benachrichtigungen',
  headline: { blocking: '{noun} kommen eventuell nicht an' },
  profileNoun: { chat: 'Nachrichten' },
  items: { 'android.battery.restricted': { title: 'Akku-Einstellung stoppt {app} im Hintergrund' } },
};

<NotificationHealthScreen strings={de} />;
```

Every check id has English copy in `EN_ITEMS` (title, detail, passed title, button label). Unknown ids (your own `custom.*` probes) fall back to the item's own `title` / `detail`.

### Building your own screen

All the logic is in `useHealthScreen()`. The visual blocks are exported separately: `HealthSummary`, `ScoreRing`, `IssueCard`, `FixButton`, `GuidedSteps`, `GuidedStepsSheet`, `SectionHeader`, `ListRow`, `Collapsible`, `DevPanel`, `StepIllustration`, `Icon`, `SevGlyph`. Wrap them in `HealthUIProvider` for theme and strings.

```tsx
const c = useHealthScreen({ profile: 'calling', appName: 'Ring' });
// c.view.sections, c.summary, c.fix(view), c.attest(view, true), c.fixStates[key].phase, c.share() ...
```

## Accessibility

- Every control has a role and a label; fix buttons read as "Set to Unrestricted: Battery setting stops Chat in the background".
- The summary is one `summary` element; the ring has a text label ("5 to fix, 1 to confirm, 5 of 11 checks passed").
- Severity is never colour alone: each group has its own glyph shape and a text heading.
- Fix progress is a polite live region, and "Fixed" / "Not changed yet" are announced.
- Dynamic Type up to 1.8x (configurable); at large sizes the summary stacks and cards drop their indent.
- Reduce Motion turns off the ring animation and uses fade instead of slide for the steps sheet and the developer view.
- Touch areas are at least 44 pt: iOS buttons are 44 pt tall; Android buttons follow Material (40 dp tall plus a 4 dp hit slop, 48 dp touch area); help links 44 pt; developer-view tabs 34 pt plus hit slop. RTL mirrors layout and directional icons.

## Privacy

The screen runs checks on the phone only. Nothing is sent anywhere unless the user taps **Share report**, and then only to the app they choose.
