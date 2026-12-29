import type { Currency, DistanceUnit, Locale } from './types';

/** Sensible starting point for each language. Everything can be changed during setup. */
export const REGION: Record<Locale, { currency: Currency; distance: DistanceUnit; dialCode: string }> = {
  en: { currency: 'EUR', distance: 'km', dialCode: '44' },
  de: { currency: 'EUR', distance: 'km', dialCode: '49' },
  pl: { currency: 'PLN', distance: 'km', dialCode: '48' },
  ru: { currency: 'RUB', distance: 'km', dialCode: '7' },
  tr: { currency: 'TRY', distance: 'km', dialCode: '90' },
};
