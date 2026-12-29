/**
 * Desktop storage: plain files the owner can see and copy.
 *   torqbook.json   every record
 *   photos/         attached photos
 *   backups/        the state before the first change of each day, last 30 kept
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createBackup, isPhotoData, isPhotoId, readBackup, usedPhotos } from '../src/core/backup';
import { today } from '../src/core/format';
import { apply, checkDatabase, emptyDatabase, RuleError } from '../src/core/rules';
import type { ActionInput, ActionName, ActionResult } from '../src/core/rules';
import type { Database } from '../src/core/types';

const KEEP = 30;
const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const readJson = (file: string): Database => checkDatabase(JSON.parse(fs.readFileSync(file, 'utf8')));

export class Store {
  readonly folder: string;
  readonly file: string;
  readonly photos: string;
  readonly backups: string;
  db: Database;
  warning = '';

  constructor(folder: string, version = '') {
    this.folder = folder;
    this.file = path.join(folder, 'torqbook.json');
    this.photos = path.join(folder, 'photos');
    this.backups = path.join(folder, 'backups');
    for (const dir of [folder, this.photos, this.backups]) fs.mkdirSync(dir, { recursive: true });
    if (version) this.copyBeforeVersion(version);
    this.db = this.read();
  }

  private dailyBackups(): string[] {
    return fs
      .readdirSync(this.backups)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort();
  }
  /** A new program version never touches the data before a copy exists. */
  private copyBeforeVersion(version: string) {
    const copy = path.join(this.backups, `before-${version}.json`);
    if (fs.existsSync(this.file) && !fs.existsSync(copy)) fs.copyFileSync(this.file, copy);
  }
  private read(): Database {
    if (!fs.existsSync(this.file) && !this.dailyBackups().length) return emptyDatabase();
    try {
      return readJson(this.file);
    } catch (e) {
      if (e instanceof RuleError && e.code === 'newerVersion') throw e;
      // A damaged file is set aside, never deleted, and the newest readable copy takes over.
      if (fs.existsSync(this.file)) fs.renameSync(this.file, path.join(this.folder, `torqbook-damaged-${Date.now()}.json`));
      for (const name of this.dailyBackups().reverse()) {
        try {
          const db = readJson(path.join(this.backups, name));
          this.write(db);
          this.warning = `The data file was damaged. The copy from ${name.slice(0, 10)} was opened, please check later records.`;
          return db;
        } catch {
          // Try the next older copy.
        }
      }
      this.warning = 'The data file was damaged and no copy could be read. The damaged file is still in the data folder.';
      return emptyDatabase();
    }
  }
  /** Writes beside the old file and swaps them, so a power cut cannot leave half a file. */
  private write(db: Database) {
    const temporary = `${this.file}.tmp`;
    const handle = fs.openSync(temporary, 'w');
    try {
      fs.writeSync(handle, JSON.stringify(db, null, 1));
      fs.fsyncSync(handle);
    } finally {
      fs.closeSync(handle);
    }
    for (let attempt = 0; ; attempt++) {
      try {
        fs.renameSync(temporary, this.file);
        return;
      } catch (e) {
        // Sync tools and virus scanners can hold the file for a moment.
        if (attempt >= 10 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
        sleep(60);
      }
    }
  }
  replace(db: Database): Database {
    const copy = path.join(this.backups, `${today()}.json`);
    if (fs.existsSync(this.file) && !fs.existsSync(copy)) {
      fs.copyFileSync(this.file, copy);
      for (const old of this.dailyBackups().slice(0, -KEEP)) fs.rmSync(path.join(this.backups, old), { force: true });
    }
    this.write(db);
    this.db = db;
    return db;
  }
  run<A extends ActionName>(name: A, input: ActionInput<A>): { db: Database; result: ActionResult<A> } {
    const r = apply(this.db, name, input);
    this.replace(r.db);
    return r;
  }

  photoFile(id: string): string | null {
    return isPhotoId(id) ? path.join(this.photos, `${id}.jpg`) : null;
  }
  savePhoto(data: unknown, id: string = randomUUID()): string {
    const file = this.photoFile(id);
    if (!isPhotoData(data) || !file) throw new Error('Not a JPEG photo');
    fs.writeFileSync(file, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
    return id;
  }
  exportBackup(): string {
    const photos: Record<string, string> = {};
    for (const id of usedPhotos(this.db)) {
      const file = this.photoFile(id);
      if (file && fs.existsSync(file)) photos[id] = `data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}`;
    }
    return createBackup(this.db, photos);
  }
  importBackup(text: string): Database {
    const { database, photos } = readBackup(text);
    if (this.db.settings.ready && !this.db.demo) {
      fs.writeFileSync(path.join(this.backups, `before-restore-${Date.now()}.json`), this.exportBackup());
    }
    for (const [id, data] of Object.entries(photos)) this.savePhoto(data, id);
    return this.replace(database);
  }
}

/**
 * The records live in Documents. If Documents moves later, which switching OneDrive on or
 * off does, the folder used last is found again through this small pointer file.
 */
export function dataFolder(documents: string, pointer: string): string {
  const usual = path.join(documents, 'Torqbook');
  const filled = (dir: string) => fs.existsSync(path.join(dir, 'torqbook.json'));
  let folder = usual;
  if (!filled(usual)) {
    try {
      const last = (JSON.parse(fs.readFileSync(pointer, 'utf8')) as { folder?: unknown }).folder;
      if (typeof last === 'string' && filled(last)) folder = last;
    } catch {
      // First start on this computer.
    }
  }
  try {
    fs.writeFileSync(pointer, JSON.stringify({ folder }));
  } catch {
    // Without the pointer only the automatic search is lost.
  }
  return folder;
}
