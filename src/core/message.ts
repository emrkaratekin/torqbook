import type { TemplateId } from './types';

export const TOKENS = ['customer', 'plate', 'vehicle', 'date', 'total', 'due', 'shop'] as const;
export type Token = (typeof TOKENS)[number];

export function fillTemplate(text: string, values: Partial<Record<Token, string>>): string {
  return text
    .replace(/\{(\w+)\}/g, (all, key: string) => ((TOKENS as readonly string[]).includes(key) ? (values[key as Token] ?? '') : all))
    .replace(/ +([,.!?])/g, '$1');
}
export const isTemplate = (id: string): id is TemplateId => ['ready', 'quote', 'service', 'inspection', 'balance'].includes(id);
