import type { ActionInput, ActionName, ActionResult, SettingsInput } from '../core/rules';
import type { Currency, Database, DistanceUnit, Locale } from '../core/types';
import { createDesktopStorage } from './desktop';
import { createWebStorage } from './web';

export interface LoadResult {
  db: Database;
  version: string;
  /** Folder the desktop app writes to. */
  path?: string;
  warning?: string;
}
export type SampleInput = SettingsInput & { locale: Locale; currency: Currency; distance: DistanceUnit };

/** The interface talks to this and never knows whether it runs in a browser or on the desktop. */
export interface AppStorage {
  kind: 'web' | 'desktop';
  load(): Promise<LoadResult>;
  run<A extends ActionName>(name: A, input: ActionInput<A>): Promise<{ db: Database; result: ActionResult<A> }>;
  loadSample(input: SampleInput): Promise<Database>;
  clear(): Promise<Database>;
  savePhoto(dataUrl: string): Promise<string>;
  photoUrl(id: string): Promise<string>;
  exportBackup(): Promise<boolean>;
  importBackup(): Promise<Database | null>;
  saveText(name: string, text: string): Promise<boolean>;
  openFolder?(): Promise<void>;
  onChange(listener: (db: Database) => void): () => void;
}
export const storage: AppStorage = window.torqbook ? createDesktopStorage(window.torqbook) : createWebStorage();
