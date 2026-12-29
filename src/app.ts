import { createContext, useContext } from 'react';
import type { RefObject } from 'react';
import type { Formatter } from './core/format';
import type { ActionInput, ActionName, ActionResult } from './core/rules';
import type { Customer, Database, Locale, Part, TemplateId, VehicleKind, VehicleView, View } from './core/types';
import type { Translator } from './i18n';

export type Page =
  'dashboard' | 'jobs' | 'job' | 'vehicles' | 'vehicle' | 'customers' | 'customer' | 'parts' | 'reminders' | 'settings' | 'help';
export interface Route {
  page: Page;
  id?: number;
  /** For a new job: the vehicle it is for. */
  vehicle?: number;
  tab?: string;
}
export interface Question {
  title: string;
  text: string;
  confirm: string;
}
/** Dialogs that can be opened from any screen. */
export type Dialog =
  | { type: 'vehicle'; vehicle?: VehicleView; kind?: VehicleKind; customerId?: number; onSaved?: (id: number) => void }
  | { type: 'customer'; customer?: Customer; onSaved?: (id: number) => void }
  | { type: 'part'; part?: Part }
  | { type: 'message'; vehicle: VehicleView; orderId?: number; template?: TemplateId }
  | { type: 'receipt'; orderId: number };

export interface AppState extends Translator {
  db: View;
  f: Formatter;
  version: string;
  path?: string;
  /** Runs a rule and saves. On failure the reason is shown and `null` comes back. */
  run<A extends ActionName>(name: A, input: ActionInput<A>): Promise<{ result: ActionResult<A> } | null>;
  attempt<T>(work: () => Promise<T>): Promise<T | null>;
  replaceDb(db: Database): void;
  /** `replace` takes the place of the current page in the browser history. */
  go(route: Route, replace?: boolean): void;
  open(dialog: Dialog): void;
  ask(question: Question): Promise<boolean>;
  toast(text: string, bad?: boolean): void;
  setLocale(locale: Locale): void;
  /** True while a job has changes that are not saved yet. */
  dirty: RefObject<boolean>;
}
export const AppContext = createContext<AppState | null>(null);
export function useApp(): AppState {
  const app = useContext(AppContext);
  if (!app) throw new Error('useApp needs the app around it');
  return app;
}
