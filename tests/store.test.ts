import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dataFolder, Store } from '../electron/store';
import { today } from '../src/core/format';

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torqbook-'));
function filled() {
  const s = new Store(temp());
  s.run('setup', { name: 'Test' });
  s.run('saveVehicle', { plate: 'A1', customerName: 'Ann' });
  return s;
}
const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';

describe('desktop files', () => {
  it('keeps the records between starts', () => {
    const s = filled();
    expect(new Store(s.folder).db).toEqual(s.db);
  });
  it('opens the latest copy when the file is damaged and keeps the damaged one', () => {
    const s = filled();
    s.run('saveVehicle', { plate: 'A2' });
    fs.writeFileSync(s.file, '{"half');
    const again = new Store(s.folder);
    expect(again.warning).toContain(today());
    expect(again.db.settings.name).toBe('Test');
    expect(fs.readdirSync(s.folder).some((f) => f.startsWith('torqbook-damaged-'))).toBe(true);
  });
  it('copies the data before a new version opens it and refuses data from the future', () => {
    const s = filled();
    new Store(s.folder, '9.9.9');
    expect(fs.existsSync(path.join(s.backups, 'before-9.9.9.json'))).toBe(true);
    fs.writeFileSync(s.file, JSON.stringify({ ...s.db, version: 2 }));
    expect(() => new Store(s.folder)).toThrow('newerVersion');
    expect(fs.existsSync(s.file)).toBe(true);
  });
  it('moves everything to another computer in one file', () => {
    const s = filled();
    const photo = s.savePhoto(JPEG);
    s.run('saveOrder', { vehicleId: s.db.vehicles[0].id, items: [{ zone: 'engine', job: 'engineOil', action: 'checked', photo }] });
    const other = new Store(temp());
    other.importBackup(s.exportBackup());
    expect(other.db).toEqual(s.db);
    expect(fs.existsSync(other.photoFile(photo) ?? '')).toBe(true);
    expect(other.photoFile('../torqbook')).toBeNull();
    expect(() => s.savePhoto('data:text/html;base64,AAAA')).toThrow();
  });
  it('finds the records again when Documents moves', () => {
    const root = temp();
    const pointer = path.join(root, 'location.json');
    const first = dataFolder(path.join(root, 'A'), pointer);
    new Store(first).run('setup', { name: 'Test' });
    expect(dataFolder(path.join(root, 'B'), pointer)).toBe(first);
    expect(dataFolder(path.join(root, 'B'), pointer)).toBe(first);
  });
});
