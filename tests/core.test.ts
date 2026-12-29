import { describe, expect, it } from 'vitest';
import { createBackup, readBackup } from '../src/core/backup';
import { addDays, addMonths, createFormatter, orderDue, parseMoney, today, whatsappNumber } from '../src/core/format';
import { fillTemplate } from '../src/core/message';
import { apply, checkDatabase, emptyDatabase, LOCALES, RuleError, TEMPLATES } from '../src/core/rules';
import type { ActionInput, ActionName, ActionResult } from '../src/core/rules';
import { REGION } from '../src/core/regions';
import { sampleDatabase } from '../src/core/sample';
import { customerSummaries, dashboard, niceCeil, priceHint, reminders, stockLevel, toView, visits } from '../src/core/selectors';
import type { WorkAction } from '../src/core/types';
import { INTERVALS, wearReport } from '../src/core/wear';
import { ZONES } from '../src/core/zones';
import { createTranslator, loadDictionary } from '../src/i18n';

function shop() {
  const s = {
    db: emptyDatabase(),
    run<A extends ActionName>(name: A, input: ActionInput<A>): ActionResult<A> {
      const r = apply(s.db, name, input);
      s.db = r.db;
      return r.result;
    },
    get view() {
      return toView(s.db);
    },
  };
  s.run('setup', { name: 'Test' });
  return s;
}
const work = (parts: number, labour = 0, extra: object = {}) => ({
  zone: 'engine',
  job: 'engineOil',
  action: 'replaced' as WorkAction,
  parts,
  labour,
  ...extra,
});
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof RuleError ? e.code : String(e);
  }
  return 'no error';
};

describe('money and dates', () => {
  it('reads amounts the way each country writes them', () => {
    for (const [text, value] of [
      ['1.250,50', 1250.5],
      ['1,250.50', 1250.5],
      ['1 250,50 zł', 1250.5],
      ['1.250', 1250],
      ['1,250', 1250],
      ['12,5', 12.5],
      ['0.125', 0.13],
      ['€ 80', 80],
      ['', 0],
    ] as const) {
      expect(parseMoney(text), text).toBe(value);
    }
    expect(parseMoney('12a')).toBeNaN();
    expect(parseMoney('-5')).toBeNaN();
  });
  it('keeps month ends inside the month', () => {
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
  });
  it('builds WhatsApp numbers from local and international input', () => {
    expect(whatsappNumber('0555 010 11 01', '90')).toBe('905550101101');
    expect(whatsappNumber('501 234 567', '48')).toBe('48501234567');
    expect(whatsappNumber('8 912 345 67 89', '7')).toBe('79123456789');
    expect(whatsappNumber('+49 171 1234567', '90')).toBe('491711234567');
    expect(whatsappNumber('0044 7700 900101', '48')).toBe('447700900101');
    expect(whatsappNumber('123', '48')).toBeNull();
  });
});

describe('customers and vehicles', () => {
  it('links a vehicle to the customer with the same phone', () => {
    const s = shop();
    s.run('saveVehicle', { plate: 'A1', customerName: 'Ann', customerPhone: '0501 234 567' });
    s.run('saveVehicle', { plate: 'A2', customerName: 'Ann N.', customerPhone: '+48 501 234 567' });
    expect(s.db.customers).toHaveLength(1);
    expect(code(() => s.run('saveVehicle', { plate: 'a-1' }))).toBe('plateTaken');
  });
  it('keeps the customer and the history when a vehicle is archived', () => {
    const s = shop();
    const v = s.run('saveVehicle', { plate: 'B1', customerName: 'Ben', customerPhone: '0501 000 001' });
    const o = s.run('saveOrder', { vehicleId: v, nextDate: '2099-01-01' });
    expect(code(() => s.run('archiveVehicle', { id: v }))).toBe('openOrder');
    expect(code(() => s.run('deleteVehicle', { id: v }))).toBe('archiveFirst');
    s.run('setStatus', { id: o, status: 'delivered' });
    s.run('archiveVehicle', { id: v });
    expect(reminders(s.view)).toHaveLength(0);
    expect(customerSummaries(s.view)[0]).toMatchObject({ active: false, orderCount: 1 });
    s.run('saveOrder', { vehicleId: v });
    expect(s.db.vehicles[0].archivedAt).toBe('');
  });
  it('leaves debts with the previous owner when a vehicle is sold', () => {
    const s = shop();
    const v = s.run('saveVehicle', { plate: 'C1', customerName: 'Old', customerPhone: '0501 000 002' });
    s.run('saveOrder', { vehicleId: v, items: [work(500)] });
    s.run('saveVehicle', { ...s.db.vehicles[0], customerId: null, customerName: 'New', customerPhone: '0501 000 003' });
    const by = Object.fromEntries(customerSummaries(s.view).map((c) => [c.name, c.due]));
    expect(by).toEqual({ Old: 500, New: 0 });
  });
  it('numbers the visits of a vehicle by date', () => {
    const s = shop();
    const v = s.run('saveVehicle', { plate: 'D1' });
    const second = s.run('saveOrder', { vehicleId: v, date: '2026-05-01' });
    const first = s.run('saveOrder', { vehicleId: v, date: '2026-01-01' });
    expect([visits(s.view, v).get(first), visits(s.view, v).get(second)]).toEqual([1, 2]);
  });
});

describe('jobs and payments', () => {
  it('takes part payments and refuses to overpay', () => {
    const s = shop();
    const v = s.run('saveVehicle', { plate: 'E1' });
    const id = s.run('saveOrder', { vehicleId: v, items: [work(100, 50)], discount: '10' });
    s.run('addPayment', { id, amount: '100', method: 'card' });
    expect(orderDue(s.db.orders[0])).toBe(40);
    expect(code(() => s.run('addPayment', { id, amount: 41, method: 'cash' }))).toBe('paymentTooHigh');
    expect(code(() => s.run('saveOrder', { ...s.db.orders[0], items: [work(20)], discount: 0 }))).toBe('overpaid');
  });
  it('changes nothing when a rule fails', () => {
    const s = shop();
    const before = structuredClone(s.db);
    expect(code(() => s.run('saveOrder', { vehicleId: 99 }))).toBe('notFound');
    expect(s.db).toEqual(before);
  });
  it('remembers what a job usually costs', () => {
    const s = shop();
    const v = s.run('saveVehicle', { plate: 'F1' });
    s.run('saveOrder', { vehicleId: v, items: [work(40, 20)] });
    s.run('saveOrder', { vehicleId: v, items: [work(60, 30)] });
    expect(priceHint(s.view, 'car', 'engine', { job: 'engineOil', name: '', action: 'replaced' })).toEqual({
      parts: 50,
      labour: 25,
      count: 2,
    });
    expect(priceHint(s.view, 'motorcycle', 'engine', { job: 'engineOil', name: '', action: 'replaced' })).toBeNull();
  });
  it('runs the clock and stops it when the job is ready', () => {
    const s = shop();
    const v = s.run('saveVehicle', { plate: 'G1' });
    const id = s.run('saveOrder', { vehicleId: v });
    s.run('toggleClock', { id });
    expect(s.db.orders[0].status).toBe('working');
    s.db.orders[0].clockStarted = new Date(Date.now() - 90_000).toISOString();
    s.run('setStatus', { id, status: 'ready' });
    expect(s.db.orders[0].clockStarted).toBe('');
    expect(s.db.orders[0].clockSeconds).toBeGreaterThanOrEqual(90);
  });
});

describe('parts stock', () => {
  it('books only the difference when a job is saved again', () => {
    const s = shop();
    const part = s.run('savePart', { name: 'Pads', stock: 5, minimum: 2, cost: 10, price: 20 });
    const v = s.run('saveVehicle', { plate: 'H1' });
    const id = s.run('saveOrder', { vehicleId: v, items: [work(20, 0, { partId: part, partQty: 2 })] });
    expect(s.db.parts[0].stock).toBe(3);
    s.run('saveOrder', { ...s.db.orders[0] });
    expect(s.db.parts[0].stock).toBe(3);
    s.run('saveOrder', { ...s.db.orders[0], items: [work(20, 0, { partId: part, partQty: 1 })] });
    expect(s.db.parts[0].stock).toBe(4);
    expect(code(() => s.run('saveOrder', { ...s.db.orders[0], items: [work(20, 0, { partId: part, partQty: 9 })] }))).toBe('stockShort');
    s.run('deleteOrder', { id });
    expect(s.db.parts[0].stock).toBe(5);
    expect(s.db.movements.reduce((t, m) => t + m.change, 0)).toBe(5);
  });
  it('keeps the name of a deleted part on the job', () => {
    const s = shop();
    const part = s.run('savePart', { name: 'Chain', stock: 1 });
    const v = s.run('saveVehicle', { plate: 'I1' });
    s.run('saveOrder', { vehicleId: v, items: [work(20, 0, { partId: part, partQty: 1 })] });
    s.run('deletePart', { id: part });
    s.run('saveOrder', { ...s.db.orders[0] });
    expect(s.db.orders[0].items[0]).toMatchObject({ partName: 'Chain', partQty: 1 });
  });
  it('shows the fill level against three times the minimum', () => {
    const base = { id: 1, name: '', sku: '', supplier: '', location: '', cost: 0, price: 0, note: '' };
    expect(stockLevel({ ...base, stock: 3, minimum: 2 })).toBe(50);
    expect(stockLevel({ ...base, stock: 90, minimum: 2 })).toBe(100);
  });
});

describe('wear forecast', () => {
  it('uses distance when it runs out before time', () => {
    const s = shop();
    const v = s.run('saveVehicle', { kind: 'motorcycle', plate: 'J1' });
    s.run('saveOrder', { vehicleId: v, date: '2026-01-01', odometer: 10_000, items: [work(1)] });
    s.run('saveOrder', { vehicleId: v, date: '2026-03-02', odometer: 13_000 });
    const r = wearReport(s.db.vehicles[0], s.db.orders, 'km', '2026-04-01');
    expect(r.odometer).toBe(14_500);
    expect(r.parts[0]).toMatchObject({ job: 'engineOil', percent: 75, level: 'soon' });
    expect(r.parts[0].due).toBe(addDays('2026-04-01', 30));
    expect(r.zones.engine).toBe('soon');
  });
  it('only counts replacements and says nothing without a record', () => {
    const s = shop();
    const v = s.run('saveVehicle', { plate: 'K1' });
    s.run('saveOrder', { vehicleId: v, items: [{ ...work(1), action: 'checked' }] });
    expect(wearReport(s.db.vehicles[0], s.db.orders, 'km').parts).toEqual([]);
  });
  it('only names zones and jobs that exist', () => {
    for (const kind of ['car', 'motorcycle'] as const)
      for (const i of INTERVALS[kind]) for (const job of [i.job, ...(i.also ?? [])]) expect(ZONES[kind][i.zone].jobs).toContain(job);
  });
});

describe('dashboard', () => {
  it('rounds gauge scales to readable numbers', () => {
    expect([0, 7, 12, 23, 41, 180, 2600].map(niceCeil)).toEqual([0, 10, 20, 25, 50, 200, 5000]);
  });
  it('measures load against the bays and payments against bills', () => {
    const s = shop();
    s.run('saveSettings', { bays: 2 });
    const v = s.run('saveVehicle', { plate: 'L1' });
    const id = s.run('saveOrder', { vehicleId: v, status: 'working', items: [work(200)] });
    s.run('addPayment', { id, amount: 50, method: 'cash' });
    expect(dashboard(s.view)).toMatchObject({ loadPercent: 50, takenToday: 50, takenMonth: 50, paidPercent: 25, due: 150, open: 1 });
  });
});

describe('backup', () => {
  it('survives a round trip with photos and refuses foreign files', () => {
    const s = shop();
    s.run('saveVehicle', { plate: 'M1', customerName: 'Mia' });
    const id = crypto.randomUUID();
    const r = readBackup(createBackup(s.db, { [id]: 'data:image/jpeg;base64,AAAA', '../x': 'data:image/jpeg;base64,AAAA' }));
    expect(r.database).toEqual(s.db);
    expect(Object.keys(r.photos)).toEqual([id]);
    for (const bad of ['', '{}', '[]', 'null', '{"format":"torqbook-backup","version":1}'])
      expect(
        code(() => readBackup(bad)),
        bad,
      ).toBe('notBackup');
    expect(code(() => checkDatabase({ ...s.db, version: 2 }))).toBe('newerVersion');
  });
});

describe('languages', async () => {
  const en = await loadDictionary('en');
  for (const locale of LOCALES) {
    const dict = await loadDictionary(locale);
    const tr = createTranslator(locale, dict);
    it(`${locale} has every text and the same placeholders`, () => {
      for (const section of ['messages', 'zones', 'jobs'] as const) expect(Object.keys(dict[section])).toEqual(Object.keys(en[section]));
      const marks = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();
      for (const [key, text] of Object.entries(dict.messages)) {
        expect(text.trim(), key).not.toBe('');
        expect(marks(text), key).toEqual(marks(en.messages[key as keyof typeof en.messages]));
      }
      for (const kind of Object.values(ZONES))
        for (const [zone, { jobs }] of Object.entries(kind)) {
          expect(dict.zones[zone], zone).toBeTruthy();
          for (const job of jobs) if (job !== 'panel') expect(dict.jobs[job], job).toBeTruthy();
        }
    });
    it(`${locale} loads the sample shop`, () => {
      const view = toView(sampleDatabase({ locale, shop: 'both', ...REGION[locale] }));
      const stats = dashboard(view);
      expect(
        stats.months.every((m) => m.amount > 0),
        JSON.stringify(stats.months),
      ).toBe(true);
      expect(stats).toMatchObject({ working: 2, ready: 1, waiting: 1, overdue: 2, running: 1 });
      expect(stats.lowParts).toBeGreaterThan(1);
      expect(createFormatter(locale, REGION[locale].currency, 'km').money(1250.5)).toMatch(/1.?250/);
      for (const id of TEMPLATES) expect(fillTemplate(tr.t(`template.text.${id}`), { plate: 'X' })).not.toMatch(/\{/);
    });
  }
  it('uses the right plural form', async () => {
    const pl = createTranslator('pl', await loadDictionary('pl'));
    const ru = createTranslator('ru', await loadDictionary('ru'));
    expect([1, 3, 5, 22].map((n) => pl.count('visits', n))).toEqual(['1 wizyta', '3 wizyty', '5 wizyt', '22 wizyty']);
    expect([1, 3, 5, 21].map((n) => ru.count('visits', n))).toEqual(['1 визит', '3 визита', '5 визитов', '21 визит']);
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
