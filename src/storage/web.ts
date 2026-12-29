/** Keeps everything in IndexedDB, in this browser only. Nothing is sent anywhere. */
import { backupName, createBackup, isPhotoData, readBackup, usedPhotos } from '../core/backup';
import { today } from '../core/format';
import { apply, checkDatabase, emptyDatabase } from '../core/rules';
import { sampleDatabase } from '../core/sample';
import type { Database } from '../core/types';
import type { AppStorage } from './index';

const NAME = 'torqbook';
const request = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
function open(): Promise<IDBDatabase> {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('state');
    r.result.createObjectStore('photos');
  };
  return request(r);
}

/** Falls back to memory where the browser forbids storage, for example in some private windows. */
interface Store {
  get(table: 'state' | 'photos', key: string): Promise<unknown>;
  write(change: (tables: { state: Writer; photos: Writer }) => void): Promise<void>;
}
interface Writer {
  put(value: unknown, key: string): void;
  clear(): void;
}
async function createStore(): Promise<Store> {
  try {
    const idb = await open();
    return {
      get: (table, key) => request(idb.transaction(table).objectStore(table).get(key)),
      write: (change) =>
        new Promise((resolve, reject) => {
          const tx = idb.transaction(['state', 'photos'], 'readwrite');
          tx.oncomplete = () => resolve();
          tx.onabort = tx.onerror = () => reject(tx.error);
          change({ state: tx.objectStore('state'), photos: tx.objectStore('photos') });
        }),
    };
  } catch {
    const memory = { state: new Map<string, unknown>(), photos: new Map<string, unknown>() };
    const writer = (m: Map<string, unknown>): Writer => ({ put: (v, k) => void m.set(k, v), clear: () => m.clear() });
    return {
      get: async (table, key) => memory[table].get(key),
      write: async (change) => change({ state: writer(memory.state), photos: writer(memory.photos) }),
    };
  }
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
const pickFile = (): Promise<File | null> =>
  new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });

export function createWebStorage(): AppStorage {
  const store = createStore();
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(NAME) : null;
  const read = async (): Promise<Database> => {
    const saved = await (await store).get('state', 'db');
    return saved ? checkDatabase(saved) : emptyDatabase();
  };
  const write = async (db: Database, photos?: Record<string, string>) => {
    await (
      await store
    ).write((t) => {
      t.state.put(db, 'db');
      if (photos) {
        t.photos.clear();
        for (const [id, data] of Object.entries(photos)) t.photos.put(data, id);
      }
    });
    channel?.postMessage('changed');
    return db;
  };
  /** Two open tabs take turns, and each change starts from what the other tab saved. */
  const exclusive = <T>(work: () => Promise<T>): Promise<T> =>
    navigator.locks ? (navigator.locks.request(NAME, work) as Promise<T>) : work();

  return {
    kind: 'web',
    load: async () => ({ db: await read(), version: __VERSION__ }),
    run: (name, input) =>
      exclusive(async () => {
        const r = apply(await read(), name, input);
        await write(r.db);
        if (name === 'setup') void navigator.storage?.persist?.();
        return r;
      }),
    loadSample: (input) => exclusive(() => write(sampleDatabase(input), {})),
    clear: () => exclusive(() => write(emptyDatabase(), {})),
    async savePhoto(data) {
      if (!isPhotoData(data)) throw new Error('storage');
      const id = crypto.randomUUID();
      await (await store).write((t) => t.photos.put(data, id));
      return id;
    },
    photoUrl: async (id) => String((await (await store).get('photos', id)) ?? ''),
    async exportBackup() {
      const db = await read();
      const photos: Record<string, string> = {};
      for (const id of usedPhotos(db)) {
        const data = await (await store).get('photos', id);
        if (isPhotoData(data)) photos[id] = data;
      }
      download(backupName(today()), createBackup(db, photos), 'application/json');
      return true;
    },
    async importBackup() {
      const file = await pickFile();
      if (!file) return null;
      const { database, photos } = readBackup(await file.text());
      return exclusive(() => write(database, photos));
    },
    async saveText(name, text) {
      download(name, text, 'text/csv;charset=utf-8');
      return true;
    },
    onChange(listener) {
      const handle = () => void read().then(listener);
      channel?.addEventListener('message', handle);
      return () => channel?.removeEventListener('message', handle);
    },
  };
}
