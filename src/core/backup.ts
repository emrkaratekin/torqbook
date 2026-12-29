import { checkDatabase, RuleError } from './rules';
import type { Database } from './types';

/** One file holds everything, and both the browser and the desktop app can read it. */
export interface Backup {
  format: 'torqbook-backup';
  version: 1;
  createdAt: string;
  database: Database;
  /** Photo id -> JPEG data URL. */
  photos: Record<string, string>;
}
export const isPhotoId = (id: string): boolean => /^[0-9a-f-]{36}$/.test(id);
export const isPhotoData = (s: unknown): s is string => typeof s === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);

export function createBackup(database: Database, photos: Record<string, string>): string {
  const backup: Backup = { format: 'torqbook-backup', version: 1, createdAt: new Date().toISOString(), database, photos };
  return JSON.stringify(backup);
}
export function readBackup(text: string): { database: Database; photos: Record<string, string> } {
  let raw: Partial<Backup> | null;
  try {
    raw = JSON.parse(text) as Partial<Backup> | null;
  } catch {
    throw new RuleError('notBackup');
  }
  if (raw?.format !== 'torqbook-backup') throw new RuleError('notBackup');
  if (Number(raw.version) > 1) throw new RuleError('newerVersion');
  const database = checkDatabase(raw.database);
  if (!database.settings.ready) throw new RuleError('notBackup');
  const photos = Object.fromEntries(Object.entries(raw.photos ?? {}).filter(([id, data]) => isPhotoId(id) && isPhotoData(data)));
  return { database, photos };
}
export const usedPhotos = (db: Database): string[] => [...new Set(db.orders.flatMap((o) => o.items.map((i) => i.photo)).filter(isPhotoId))];
export const backupName = (date: string): string => `Torqbook backup ${date}.json`;
