/**
 * Guided steps: short, per-phone-maker instructions shown when a settings
 * screen cannot be opened directly, when the fix did not change the setting,
 * or when the user taps "Show me how".
 *
 * Resolution order (first hit wins):
 *   1. `stepsFor` prop (app override, applied in useHealthScreen)
 *   2. item.fix.manualSteps from the runtime
 *   3. app template `<makerKey>:<purpose>` (from the `stepTemplates` prop)
 *   4. maker steps from the android-oem-settings guidance dataset
 *      (CC-BY-4.0, sourced; purpose falls back along TOPIC_CHAIN)
 *   5. template `<platform>:<itemId>` (iOS)
 *   6. template `<purpose>` (stock Android wording)
 *   7. generic steps from the guidance dataset
 * A final "come back" step is always appended (re-check happens on return).
 *
 * Markup: **bold** marks the exact words the user sees on screen.
 * Wording is English. Translate or extend with the `stepTemplates` prop
 * (merged over STEP_TEMPLATES), or replace per item with `stepsFor`.
 */
import { guidance as GUIDANCE } from 'android-oem-settings';
import type { GuidanceDocument, GuidanceTopic } from 'android-oem-settings';
import type { DeviceInfo, DiagnosisItem, Purpose } from '../contract';

/** Which vector illustration a step shows (drawn in illustrations.tsx). */
export type StepArt =
  'tap-row' | 'choose-option' | 'toggle' | 'find-app' | 'come-back';

export interface GuidedStep {
  /** Text with **bold** for on-screen words. `{app}` is replaced. */
  text: string;
  art: StepArt;
}

export interface StepTemplate {
  steps: GuidedStep[];
  /** ROM wording the steps were written for ("One UI 5 to 7"). */
  writtenFor?: string;
}

const tap = (text: string): GuidedStep => ({ text, art: 'tap-row' });
const choose = (text: string): GuidedStep => ({ text, art: 'choose-option' });
const toggle = (text: string): GuidedStep => ({ text, art: 'toggle' });
const find = (text: string): GuidedStep => ({ text, art: 'find-app' });

/** Default (English) templates. Export so apps can extend or translate. */
export const STEP_TEMPLATES: Record<string, StepTemplate> = {
  // ---------------- AOSP wording (any maker) ----------------
  'battery-usage-detail': {
    steps: [tap('Tap **Battery**'), choose('Choose **Unrestricted**')],
  },
  'battery-optimization': {
    steps: [
      find('Find **{app}** (switch the list to **All apps**)'),
      choose('Choose **Don’t optimize**'),
    ],
  },
  'battery': {
    steps: [tap('Tap **Battery**'), choose('Choose **No restrictions**')],
  },
  'background-activity': {
    steps: [
      tap('Tap **Battery**'),
      toggle('Turn on **Allow background activity**'),
    ],
  },
  'autostart': {
    steps: [
      find('Find **{app}** in the list'),
      toggle('Turn on **Auto-start**'),
    ],
  },
  'app-launch': {
    steps: [
      find('Find **{app}** in the list'),
      toggle('Turn off **Manage automatically**'),
      toggle(
        'Turn on **Auto-launch**, **Secondary launch** and **Run in background**'
      ),
    ],
  },
  'sleeping-apps': {
    steps: [
      tap('Open **Sleeping apps** and **Deep sleeping apps**'),
      find('If **{app}** is listed, remove it'),
    ],
  },
  'power-saver': { steps: [toggle('Turn off **Battery Saver**')] },
  'notifications': { steps: [toggle('Turn on **Allow notifications**')] },
  'channel-notifications': {
    steps: [
      toggle('Turn on the switch at the top'),
      choose('Choose **Alerting** or **Pop on screen**'),
    ],
  },
  'permissions': {
    steps: [tap('Tap **Permissions**'), choose('Choose **Allow**')],
  },
  'full-screen-intent': {
    steps: [toggle('Turn on **Allow full screen notifications**')],
  },
  'exact-alarm': {
    steps: [toggle('Turn on **Allow setting alarms and reminders**')],
  },
  'dnd': {
    steps: [
      toggle('Turn off **Do Not Disturb**, or add **{app}** to its exceptions'),
    ],
  },
  'data-saver': {
    steps: [
      tap('Tap **Mobile data**'),
      toggle('Turn on **Allow background data usage**'),
      toggle('Turn on **Allow data usage while Data Saver is on**'),
    ],
  },
  'unused-app-restrictions': {
    steps: [toggle('Turn off **Pause app activity if unused**')],
  },
  'app-details': {
    steps: [tap('Tap **Battery**'), choose('Choose **Unrestricted**')],
  },
  'manager-home': {
    steps: [
      tap('Open the battery or app launch section'),
      find('Find **{app}** and allow it to run in the background'),
    ],
  },
  'settings': {
    steps: [
      tap('Open **Apps**'),
      find('Find **{app}**'),
      tap('Check **Notifications** and **Battery**'),
    ],
  },

  // ---------------- iOS (keyed by item id) ----------------
  'ios:ios.notifications.denied': {
    steps: [
      tap('Tap **Notifications**'),
      toggle('Turn on **Allow Notifications**'),
    ],
  },
  'ios:ios.notifications.provisional': {
    steps: [
      tap('Tap **Notifications**'),
      choose('Under **Alerts**, choose **Lock Screen** and **Banners**'),
    ],
  },
  'ios:ios.alerts.disabled': {
    steps: [
      tap('Tap **Notifications**'),
      choose('Under **Alerts**, choose **Banners**'),
    ],
  },
  'ios:ios.alert-style.none': {
    steps: [
      tap('Tap **Notifications**'),
      choose('Under **Alerts**, tick **Banners**'),
    ],
  },
  'ios:ios.sound.disabled': {
    steps: [tap('Tap **Notifications**'), toggle('Turn on **Sounds**')],
  },
  'ios:ios.badge.disabled': {
    steps: [tap('Tap **Notifications**'), toggle('Turn on **Badges**')],
  },
  'ios:ios.lockscreen.disabled': {
    steps: [
      tap('Tap **Notifications**'),
      choose('Under **Alerts**, choose **Lock Screen**'),
    ],
  },
  'ios:ios.notification-center.disabled': {
    steps: [
      tap('Tap **Notifications**'),
      choose('Under **Alerts**, choose **Notification Center**'),
    ],
  },
  'ios:ios.time-sensitive.disabled': {
    steps: [
      tap('Tap **Notifications**'),
      toggle('Turn on **Time Sensitive Notifications**'),
    ],
  },
  'ios:ios.critical-alerts.disabled': {
    steps: [
      tap('Tap **Notifications**'),
      toggle('Turn on **Critical Alerts**'),
    ],
  },
  'ios:ios.scheduled-summary.enabled': {
    steps: [
      tap('Tap **Notifications**'),
      choose('Choose **Immediate Delivery**'),
    ],
  },
  'ios:ios.background-refresh.disabled': {
    steps: [toggle('Turn on **Background App Refresh**')],
  },
  'ios:ios.low-power-mode.on': {
    steps: [
      tap('Open **Settings** and tap **Battery**'),
      toggle('Turn off **Low Power Mode**'),
    ],
  },
  'ios:ios.focus.active': {
    steps: [
      tap('Open **Control Center**'),
      tap('Tap **Focus** to turn it off'),
    ],
  },
};

/** Fallback purpose per item id, used when item.fix?.purpose is missing. */
export const ITEM_PURPOSE: Record<string, Purpose> = {
  'android.notifications.permission-denied': 'notifications',
  'android.notifications.blocked': 'notifications',
  'android.notifications.paused': 'unused-app-restrictions',
  'android.channel.blocked': 'channel-notifications',
  'android.channel.low-importance': 'channel-notifications',
  'android.channel-group.blocked': 'notifications',
  'android.battery.restricted': 'battery-usage-detail',
  'android.battery.optimized': 'battery-usage-detail',
  'android.battery.saver-on': 'power-saver',
  'android.hibernation.eligible': 'unused-app-restrictions',
  'android.data-saver.restricted': 'data-saver',
  'android.process.killed': 'battery',
  'android.boot.autostart-blocked': 'autostart',
  'android.exact-alarm.denied': 'exact-alarm',
  'android.fsi.denied': 'full-screen-intent',
  'android.dnd.active': 'dnd',
  'oem.autostart': 'autostart',
  'oem.background-activity': 'background-activity',
  'oem.app-launch': 'app-launch',
  'oem.sleeping-apps': 'sleeping-apps',
  'oem.battery': 'battery',
  'oem.sony.stamina': 'power-saver',
};

/** Makers that share templates (dataset maker key -> template key). */
export const MAKER_ALIASES: Record<string, string> = {
  redmi: 'xiaomi',
  poco: 'xiaomi',
  iqoo: 'vivo',
};

export interface StepLink {
  title: string;
  url: string;
}

export interface ResolvedSteps {
  steps: GuidedStep[];
  writtenFor?: string;
  /** "More help" links (e.g. dontkillmyapp.com for the maker). */
  links?: StepLink[];
  /** Where the steps came from. */
  origin:
    | 'override'
    | 'runtime'
    | 'template-maker'
    | 'dataset-maker'
    | 'platform'
    | 'generic'
    | 'dataset-generic'
    | 'none';
}

export interface ResolveStepsOptions {
  templates?: Record<string, StepTemplate>;
  comeBackText?: string;
  /** Guidance document (defaults to the bundled android-oem-settings one). Pass `null` to skip it. */
  guidance?: GuidanceDocument | null;
}

/**
 * Guidance topics to try per purpose, in order. Makers file the same switch
 * under different pages (Samsung: "battery"; Pixel: "battery-usage-detail").
 */
export const TOPIC_CHAIN: Partial<Record<Purpose, GuidanceTopic[]>> = {
  'battery-usage-detail': [
    'battery-usage-detail',
    'battery',
    'battery-optimization',
  ],
  'battery-optimization': ['battery-optimization', 'battery'],
  'app-details': ['battery', 'battery-usage-detail'],
  'background-activity': ['background-activity', 'battery'],
  'autostart': ['autostart', 'app-launch'],
  'app-launch': ['app-launch', 'autostart'],
};

const COME_BACK: GuidedStep = {
  text: 'Come back here. We check again.',
  art: 'come-back',
};

export function purposeOf(item: DiagnosisItem): Purpose | undefined {
  return item.fix?.purpose ?? ITEM_PURPOSE[item.id];
}

/** Pick an illustration from the wording of a free-text step. */
export function inferArt(text: string): StepArt {
  const t = text.toLowerCase();
  if (/\bturn (on|off)\b|\b(enable|disable|switch (on|off))\b/.test(t)) {
    return 'toggle';
  }
  if (/\b(choose|select|set (it )?to)\b/.test(t)) return 'choose-option';
  if (/\b(find|add|remove|long-press|search)\b/.test(t)) return 'find-app';
  return 'tap-row';
}

/**
 * Convert one dataset step to UI markup: `{appName}` -> `{app}`, quoted
 * on-screen labels -> **bold**, "A > B" -> "A › B".
 */
export function fromDatasetText(text: string): string {
  return text
    .split('{appName}')
    .join('{app}')
    .replace(/["\u201C]([^"\u201C\u201D]+)["\u201D]/g, '**$1**')
    .replace(/ > /g, ' \u203A ');
}

function fromDataset(steps: readonly string[]): GuidedStep[] {
  return steps.map((raw) => {
    const text = fromDatasetText(raw);
    return { text, art: inferArt(raw) };
  });
}

function topicsFor(purpose: Purpose): GuidanceTopic[] {
  return TOPIC_CHAIN[purpose] ?? [purpose];
}

export function resolveSteps(
  item: DiagnosisItem,
  device: Pick<DeviceInfo, 'makerKey' | 'platform'> | null,
  opts: ResolveStepsOptions = {}
): ResolvedSteps {
  const templates = opts.templates ?? STEP_TEMPLATES;
  const doc = opts.guidance === undefined ? GUIDANCE : opts.guidance;
  const back: GuidedStep = opts.comeBackText
    ? { text: opts.comeBackText, art: 'come-back' }
    : COME_BACK;
  const withBack = (s: GuidedStep[]) => [...s, back];

  const rawMaker = device?.makerKey ?? null;
  const maker = rawMaker ? (MAKER_ALIASES[rawMaker] ?? rawMaker) : null;
  const makerDoc =
    doc && maker && item.platform === 'android'
      ? (doc.makers[maker] ?? doc.makers[rawMaker ?? ''])
      : undefined;
  const links = makerDoc?.links.length ? [...makerDoc.links] : undefined;

  const manual = item.fix?.manualSteps;
  if (manual && manual.length) {
    return {
      steps: withBack(
        manual.map((text) => ({
          text: fromDatasetText(text),
          art: inferArt(text),
        }))
      ),
      origin: 'runtime',
      links,
    };
  }
  const purpose = purposeOf(item);
  if (maker && purpose) {
    const t = templates[`${maker}:${purpose}`];
    if (t) {
      return {
        steps: withBack(t.steps),
        writtenFor: t.writtenFor,
        origin: 'template-maker',
        links,
      };
    }
  }
  if (makerDoc && purpose) {
    for (const topic of topicsFor(purpose)) {
      const own = makerDoc.steps[topic];
      if (own && own.length) {
        return {
          steps: withBack(fromDataset(own)),
          origin: 'dataset-maker',
          links,
        };
      }
    }
  }
  const plat = templates[`${item.platform}:${item.id}`];
  if (plat) {
    return {
      steps: withBack(plat.steps),
      writtenFor: plat.writtenFor,
      origin: 'platform',
      links,
    };
  }
  if (purpose) {
    const t = templates[purpose];
    if (t) {
      return {
        steps: withBack(t.steps),
        writtenFor: t.writtenFor,
        origin: 'generic',
        links,
      };
    }
    if (doc && item.platform === 'android') {
      for (const topic of topicsFor(purpose)) {
        const gen = doc.generic.steps[topic];
        if (gen && gen.length) {
          return {
            steps: withBack(fromDataset(gen)),
            origin: 'dataset-generic',
            links,
          };
        }
      }
    }
  }
  return { steps: [], origin: 'none', links };
}

/** Split "**bold**" markup into segments. */
export function parseBold(text: string): { text: string; bold: boolean }[] {
  const out: { text: string; bold: boolean }[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) {
      out.push({ text: text.slice(last, m.index), bold: false });
    }
    out.push({ text: m[1] ?? '', bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    out.push({ text: text.slice(last), bold: false });
  }
  return out;
}
