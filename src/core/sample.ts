/** Invented records for the demo. Names, plates and numbers do not belong to anyone. */
import { addDays, addMonths, round, today } from './format';
import { apply, emptyDatabase } from './rules';
import type { ActionInput, ActionName, ActionResult, SettingsInput, WorkItemInput } from './rules';
import type { Currency, Database, Locale, OrderStatus, WorkAction } from './types';

const RATE: Record<Currency, number> = { EUR: 1, USD: 1.1, GBP: 0.85, PLN: 4.25, RUB: 95, TRY: 45 };
const WORDS: Record<Locale, { shop: string; brake: string; clutch: string; shake: string; oil: string; dent: string }> = {
  en: {
    shop: 'North Side Garage',
    brake: 'Brakes squeal, dent in the right front door.',
    clutch: 'Clutch slips uphill.',
    shake: 'Shakes when pulling away.',
    oil: 'Oil service, knocking from the front.',
    dent: 'Dent pulled',
  },
  de: {
    shop: 'Werkstatt Nord',
    brake: 'Bremsen quietschen, Delle in der rechten Vordertür.',
    clutch: 'Kupplung rutscht am Berg.',
    shake: 'Ruckelt beim Anfahren.',
    oil: 'Ölservice, Klopfen von vorn.',
    dent: 'Delle entfernt',
  },
  pl: {
    shop: 'Warsztat Północ',
    brake: 'Piszczą hamulce, wgniecenie prawych przednich drzwi.',
    clutch: 'Sprzęgło ślizga się pod górę.',
    shake: 'Szarpie przy ruszaniu.',
    oil: 'Wymiana oleju, stuki z przodu.',
    dent: 'Usunięto wgniecenie',
  },
  ru: {
    shop: 'Автосервис Север',
    brake: 'Скрипят тормоза, вмятина на передней правой двери.',
    clutch: 'Сцепление буксует в гору.',
    shake: 'Дёргается при старте.',
    oil: 'Замена масла, стук спереди.',
    dent: 'Вмятина убрана',
  },
  tr: {
    shop: 'Kuzey Oto Servis',
    brake: 'Frende ses var, sağ ön kapıda göçük.',
    clutch: 'Yokuşta debriyaj kaçırıyor.',
    shake: 'Kalkışta titreme yapıyor.',
    oil: 'Yağ bakımı, önden ses geliyor.',
    dent: 'Göçük düzeltildi',
  },
};

export function sampleDatabase(settings: SettingsInput & { locale: Locale; currency: Currency; distance: 'km' | 'mi' }): Database {
  const words = WORDS[settings.locale];
  const now = today();
  let db = emptyDatabase();
  const run = <A extends ActionName>(name: A, input: ActionInput<A>): ActionResult<A> => {
    const r = apply(db, name, input);
    db = r.db;
    return r.result;
  };
  const cash = (eur: number) => {
    const v = eur * RATE[settings.currency];
    return v >= 1000 ? Math.round(v / 50) * 50 : v >= 100 ? Math.round(v / 5) * 5 : Math.round(v);
  };
  const far = (km: number) => (settings.distance === 'mi' ? Math.round(km / 1.609) : km);
  run('setup', {
    ...settings,
    name: settings.name || words.shop,
    phone: '+44 7700 900100',
    bays: 4,
    hourlyRate: cash(60),
    monthlyTarget: cash(3500),
  });

  const part = (
    name: string,
    sku: string,
    location: string,
    stock: number,
    minimum: number,
    cost: number,
    price: number,
    supplier = 'Parts Direct',
  ) => run('savePart', { name, sku, location, stock, minimum, cost: cash(cost), price: cash(price), supplier });
  const oil = part('Engine oil 5W-30, 5 L', 'OIL-530-5', 'A1', 14, 4, 24, 42);
  const oilFilter = part('Oil filter', 'OF-1042', 'A2', 11, 5, 5, 11);
  const padsCar = part('Brake pads, front', 'BP-2208', 'B1', 7, 2, 22, 45);
  const padsMoto = part('Brake pads, motorcycle', 'BP-M07', 'B2', 6, 2, 14, 29, 'Moto Supply');
  const belt = part('CVT belt', 'CVT-125', 'C3', 2, 2, 17, 34, 'Moto Supply');
  const chain = part('Chain and sprocket kit', 'CSK-525', 'C1', 2, 1, 78, 129, 'Moto Supply');
  part('Air filter', 'AF-3310', 'A3', 9, 2, 8, 17);
  part('Spark plug', 'SP-ILZ6', 'A4', 22, 8, 6, 12);
  part('Coolant, 5 L', 'CL-G12', 'D1', 5, 2, 11, 22);
  part('Wiper blades, pair', 'WB-650', 'D2', 1, 3, 9, 19);

  const item = (
    zone: string,
    job: string,
    action: WorkAction,
    parts = 0,
    labour = 0,
    more: Partial<WorkItemInput> = {},
  ): WorkItemInput => ({ zone, job, action, parts: cash(parts), labour: cash(labour), ...more });
  const oilService = (labour = 35) => [
    item('engine', 'engineOil', 'replaced', 42, labour, { partId: oil, partQty: 1 }),
    item('engine', 'oilFilter', 'replaced', 11, 0, { partId: oilFilter, partQty: 1 }),
  ];
  const car = (
    plate: string,
    make: string,
    model: string,
    year: number,
    body: 'sedan' | 'hatchback' | 'suv' | 'van',
    customerName: string,
    customerPhone: string,
    inspection = '',
  ) =>
    run('saveVehicle', {
      kind: 'car',
      plate,
      make,
      model,
      year,
      body,
      customerName,
      customerPhone,
      inspectionDate: inspection,
      fuel: 'petrol',
    });
  const bike = (
    plate: string,
    make: string,
    model: string,
    year: number,
    body: 'naked' | 'scooter',
    customerName: string,
    customerPhone: string,
    inspection = '',
  ) =>
    run('saveVehicle', {
      kind: 'motorcycle',
      plate,
      make,
      model,
      year,
      body,
      customerName,
      customerPhone,
      inspectionDate: inspection,
      fuel: 'petrol',
    });
  const order = (
    vehicleId: number,
    date: string,
    km: number,
    status: OrderStatus,
    items: WorkItemInput[],
    paid: number | 'all' | 0,
    more: { complaint?: string; next?: string } = {},
  ) => {
    const id = run('saveOrder', { vehicleId, date, odometer: far(km), status, items, complaint: more.complaint, nextDate: more.next });
    const total = items.reduce((t, i) => t + Number(i.parts) + Number(i.labour), 0);
    if (paid) run('addPayment', { id, amount: paid === 'all' ? total : Math.min(total, cash(paid)), method: 'card' });
    return id;
  };
  const ago = (months: number, day: number) => `${addMonths(`${now.slice(0, 7)}-01`, -months).slice(0, 8)}${String(day).padStart(2, '0')}`;

  const shop = settings.shop ?? 'both';
  if (shop !== 'motorcycle') {
    const golf = car('WX 41 KLM', 'Volkswagen', 'Golf', 2019, 'hatchback', 'Anna Nowak', '+44 7700 900101', addDays(now, 18));
    const bmw = car('B TQ 318', 'BMW', '3 Series', 2017, 'sedan', 'Thomas Weber', '+44 7700 900102', addDays(now, 96));
    const duster = car('LN68 TQB', 'Dacia', 'Duster', 2021, 'suv', 'James Carter', '+44 7700 900103');
    const transit = car('PO 7TQ82', 'Ford', 'Transit', 2016, 'van', 'Bright Bakery', '+44 7700 900104', addDays(now, -4));
    const old = car('KR 5TQ19', 'Opel', 'Astra', 2007, 'hatchback', 'Peter Lange', '+44 7700 900105');
    order(old, ago(8, 11), 231_000, 'delivered', oilService(), 'all');
    run('archiveVehicle', { id: old });
    order(
      transit,
      ago(5, 6),
      162_300,
      'delivered',
      [
        item('engine', 'timingBelt', 'replaced', 310, 420),
        item('engine', 'waterPump', 'replaced', 95, 60),
        item('frontWheel', 'tyre', 'replaced', 340, 60),
      ],
      'all',
    );
    order(
      bmw,
      ago(5, 19),
      88_200,
      'delivered',
      [...oilService(), item('frontBrake', 'pads', 'replaced', 90, 80), item('intake', 'airFilter', 'replaced', 17, 10)],
      'all',
    );
    order(
      golf,
      ago(4, 9),
      71_900,
      'delivered',
      [...oilService(), item('interior', 'cabinFilter', 'replaced', 19, 10), item('frontWheel', 'tyre', 'replaced', 360, 60)],
      'all',
      { next: addDays(now, 9) },
    );
    order(
      duster,
      ago(3, 14),
      48_000,
      'delivered',
      [item('frontSuspension', 'stabLink', 'replaced', 45, 70), item('steering', 'alignment', 'repaired', 0, 75), ...oilService()],
      'all',
    );
    order(
      transit,
      ago(2, 3),
      171_800,
      'delivered',
      [
        item('rearBrake', 'pads', 'replaced', 80, 90),
        item('exhaust', 'muffler', 'replaced', 210, 110),
        item('electrics', 'battery', 'replaced', 135, 20),
      ],
      'all',
      { next: addDays(now, -6) },
    );
    order(
      bmw,
      ago(1, 12),
      95_400,
      'delivered',
      [item('gearbox', 'clutchKit', 'replaced', 460, 520), item('gearbox', 'gearOil', 'replaced', 60, 0)],
      700,
      { complaint: words.clutch, next: addDays(now, 24) },
    );
    const audi = car('DW 3TQ77', 'Audi', 'A4', 2018, 'sedan', 'Marta Zielinska', '+44 7700 900109', addDays(now, 61));
    order(
      audi,
      ago(0, 1),
      104_300,
      'delivered',
      [
        item('engine', 'timingBelt', 'replaced', 340, 460),
        item('engine', 'waterPump', 'replaced', 110, 40),
        item('cooling', 'coolant', 'replaced', 22, 15),
        item('rearSuspension', 'shocks', 'replaced', 190, 130),
      ],
      'all',
      { next: addMonths(now, 11) },
    );
    order(
      golf,
      addDays(now, 0),
      78_450,
      'working',
      [
        item('frontBrake', 'pads', 'replaced', 45, 80, { partId: padsCar, partQty: 1 }),
        item('frontBrake', 'disc', 'checked'),
        item('frontRightDoor', 'panel', 'painted', 60, 240, { note: words.dent }),
      ],
      150,
      { complaint: words.brake },
    );
    order(duster, addDays(now, -1), 53_200, 'ready', [...oilService(), item('frontSuspension', 'ballJoint', 'replaced', 48, 85)], 0, {
      complaint: words.oil,
      next: addMonths(now, 12),
    });
    order(transit, addDays(now, 0), 176_100, 'waiting', [], 0, { complaint: words.clutch });
  }
  if (shop !== 'car') {
    const mt = bike('GD 07 MTQ', 'Yamaha', 'MT-07', 2021, 'naked', 'Sofia Rossi', '+44 7700 900106', addDays(now, 44));
    const pcx = bike('34 TQB 125', 'Honda', 'PCX 125', 2022, 'scooter', 'Emre Aydin', '+44 7700 900107');
    const duke = bike('M TQ 390', 'KTM', '390 Duke', 2020, 'naked', 'Lukas Bauer', '+44 7700 900108');
    order(mt, ago(5, 22), 9_100, 'delivered', [...oilService(25), item('drive', 'chainAdjust', 'repaired', 0, 20)], 'all');
    order(
      duke,
      ago(4, 25),
      15_300,
      'delivered',
      [item('drive', 'chainKit', 'replaced', 129, 65, { partId: chain, partQty: 1 }), item('fork', 'forkSeals', 'replaced', 48, 110)],
      'all',
    );
    order(
      mt,
      ago(2, 8),
      14_600,
      'delivered',
      [item('frontBrake', 'pads', 'replaced', 58, 40, { partId: padsMoto, partQty: 2 }), item('rearWheel', 'tyre', 'replaced', 165, 35)],
      'all',
      { next: addDays(now, 5) },
    );
    order(
      pcx,
      ago(1, 20),
      10_900,
      'delivered',
      [item('engine', 'engineOil', 'replaced', 18, 20), item('rearWheel', 'tyre', 'replaced', 62, 25)],
      'all',
    );
    order(
      duke,
      ago(0, 1),
      21_700,
      'delivered',
      [...oilService(25), item('frontWheel', 'tyre', 'replaced', 140, 35), item('engine', 'valveAdjust', 'repaired', 0, 160)],
      'all',
    );
    const live = order(
      pcx,
      addDays(now, 0),
      12_100,
      'working',
      [item('clutch', 'cvtBelt', 'replaced', 34, 45, { partId: belt, partQty: 1 }), item('clutch', 'variatorRollers', 'replaced', 21, 0)],
      0,
      { complaint: words.shake },
    );
    const o = db.orders.find((x) => x.id === live);
    if (o) Object.assign(o, { clockSeconds: 2_520, clockStarted: new Date().toISOString() });
  }
  // The rules stamp today's date, the demo needs a past.
  for (const o of db.orders) for (const p of o.payments) p.date = o.date;
  for (const m of db.movements) m.date = db.orders.find((o) => o.id === m.orderId)?.date ?? ago(6, 2);
  db.settings.monthlyTarget = round(db.settings.monthlyTarget);
  return { ...db, demo: true };
}
