import type { Locale, WorkItem } from '../core/types';
import en from './locales/en.json';

export type MessageKey = keyof (typeof en)['messages'];
export type Dictionary = { messages: Record<MessageKey, string>; zones: Record<string, string>; jobs: Record<string, string> };

/** Each language says its own name, so nobody has to read a foreign list. */
export const LANGUAGES: Record<Locale, string> = { en: 'English', de: 'Deutsch', pl: 'Polski', ru: 'Русский', tr: 'Türkçe' };

const LOADERS: Record<Locale, () => Promise<Dictionary>> = {
  en: async () => en,
  de: async () => (await import('./locales/de.json')).default,
  pl: async () => (await import('./locales/pl.json')).default,
  ru: async () => (await import('./locales/ru.json')).default,
  tr: async () => (await import('./locales/tr.json')).default,
};
export const loadDictionary = (locale: Locale): Promise<Dictionary> => LOADERS[locale]();
export const english: Dictionary = en;

type Params = Record<string, string | number>;
export interface Translator {
  locale: Locale;
  t: (key: MessageKey, params?: Params) => string;
  /** Picks the plural form for `n`. Forms are separated by "^" in the order one, few, many. */
  count: (key: MessageKey, n: number) => string;
  zone: (id: string) => string;
  job: (item: Pick<WorkItem, 'job' | 'name' | 'zone'>) => string;
}
export function createTranslator(locale: Locale, dict: Dictionary): Translator {
  const rules = new Intl.PluralRules(locale);
  const fill = (s: string, params: Params = {}) => s.replace(/\{(\w+)\}/g, (all, k: string) => (k in params ? String(params[k]) : all));
  const zone = (id: string) => dict.zones[id] ?? id;
  return {
    locale,
    t: (key, params) => fill(dict.messages[key], params),
    count: (key, n) => {
      const forms = dict.messages[key].split('^');
      const at = { zero: 0, one: 0, two: 1, few: 1, many: 2, other: forms.length - 1 }[rules.select(n)];
      return fill(forms[Math.min(at, forms.length - 1)], { n });
    },
    zone,
    job: (item) => item.name || (item.job === 'panel' ? zone(item.zone) : (dict.jobs[item.job] ?? item.job)),
  };
}
