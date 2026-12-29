import type { Currency, DistanceUnit, Locale, Order } from './types';

export const LANGUAGE_TAG: Record<Locale, string> = { en: 'en-GB', de: 'de-DE', pl: 'pl-PL', ru: 'ru-RU', tr: 'tr-TR' };

/** Local calendar date as YYYY-MM-DD. */
export function today(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parseDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s: string, days: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + days);
  return today(d);
}
/** 30 November + 3 months is 28 February, it never spills into March. */
export function addMonths(s: string, months: number): string {
  const d = parseDate(s);
  const r = new Date(d.getFullYear(), d.getMonth() + months, 1);
  r.setDate(Math.min(d.getDate(), new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()));
  return today(r);
}
export function daysUntil(s: string, from = today()): number {
  return Math.round((parseDate(s).getTime() - parseDate(from).getTime()) / 86_400_000);
}

export const round = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Reads money the way people type it in any of the supported countries:
 * "1.250,50", "1,250.50", "1 250,50", "1250.5". Empty is 0, anything else is NaN.
 */
export function parseMoney(v: unknown): number {
  if (typeof v === 'number') return round(v);
  let s = String(v ?? '').replace(/[\s\u00a0\u202f'’]|[$€£₺₽]|zł|TL/gi, '');
  if (!s) return 0;
  const dot = s.lastIndexOf('.');
  const comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) {
    // The separator that comes last is the decimal one.
    s = dot > comma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (dot >= 0 || comma >= 0) {
    const sep = dot >= 0 ? '.' : ',';
    const grouped = new RegExp(`^[1-9]\\d{0,2}(\\${sep}\\d{3})+$`).test(s);
    s = grouped ? s.replaceAll(sep, '') : s.replace(sep, '.');
  }
  return /^\d+(\.\d+)?$/.test(s) ? round(Number(s)) : NaN;
}
export function parseInteger(v: unknown): number | null {
  const digits = String(v ?? '').replace(/\D/g, '');
  return digits ? Number(digits) : null;
}

export interface Formatter {
  money: (n: number) => string;
  number: (n: number) => string;
  distance: (n: number) => string;
  date: (s: string) => string;
  longDate: (s: string) => string;
  month: (s: string) => string;
}
export function createFormatter(locale: Locale, currency: Currency, unit: DistanceUnit): Formatter {
  const tag = LANGUAGE_TAG[locale];
  const whole = new Intl.NumberFormat(tag, { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const exact = new Intl.NumberFormat(tag, { style: 'currency', currency, minimumFractionDigits: 2 });
  const plain = new Intl.NumberFormat(tag);
  const date = new Intl.DateTimeFormat(tag, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const long = new Intl.DateTimeFormat(tag, { weekday: 'long', day: 'numeric', month: 'long' });
  const month = new Intl.DateTimeFormat(tag, { month: 'short' });
  return {
    money: (n) => (round(n) % 1 ? exact : whole).format(round(n)),
    number: (n) => plain.format(n),
    distance: (n) => `${plain.format(n)} ${unit}`,
    date: (s) => (s ? date.format(parseDate(s)) : ''),
    longDate: (s) => long.format(parseDate(s)),
    month: (s) => month.format(parseDate(`${s.slice(0, 7)}-01`)),
  };
}

/** Case, accents, spaces and punctuation do not matter when searching. */
export const searchKey = (s: unknown): string =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/ł/g, 'l')
    .replace(/[^\p{L}\p{N}]/gu, '');
export const plateKey = (s: unknown): string =>
  String(s ?? '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toUpperCase()
    .replace(/İ/g, 'I');
/** The last nine digits identify a phone number with or without its country code. */
export const phoneKey = (s: unknown): string =>
  String(s ?? '')
    .replace(/\D/g, '')
    .slice(-9);

/** Number in the form wa.me expects, or null when it cannot be a full number. */
export function whatsappNumber(phone: string, dialCode: string): string | null {
  const raw = phone.trim();
  let d = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return d.length >= 10 ? d : null;
  if (d.startsWith('00')) return d.length >= 12 ? d.slice(2) : null;
  if (dialCode === '7' && d.length === 11 && d[0] === '8') d = d.slice(1);
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length < 7) return null;
  return d.length > 10 && d.startsWith(dialCode) ? d : dialCode + d;
}

export const orderTotal = (o: Pick<Order, 'items' | 'discount'>): number =>
  round(Math.max(0, o.items.reduce((t, i) => t + i.parts + i.labour, 0) - o.discount));
export const orderPaid = (o: Pick<Order, 'payments'>): number => round(o.payments.reduce((t, p) => t + p.amount, 0));
export const orderDue = (o: Pick<Order, 'items' | 'discount' | 'payments'>): number => round(orderTotal(o) - orderPaid(o));
