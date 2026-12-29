/**
 * Every rule of the shop lives here. The web app and the desktop app run this same
 * file; only the place the result is stored differs.
 */
import { orderDue, orderTotal, parseInteger, parseMoney, phoneKey, plateKey, today } from './format';
import type {
  BodyType,
  Currency,
  Customer,
  Database,
  DistanceUnit,
  Fuel,
  Locale,
  MovementReason,
  Order,
  OrderStatus,
  Part,
  PaymentMethod,
  Settings,
  ShopKind,
  TemplateId,
  Theme,
  Vehicle,
  VehicleKind,
  WorkAction,
} from './types';

export const LOCALES: Locale[] = ['en', 'de', 'pl', 'ru', 'tr'];
export const CURRENCIES: Currency[] = ['EUR', 'USD', 'GBP', 'PLN', 'RUB', 'TRY'];
export const STATUSES: OrderStatus[] = ['waiting', 'working', 'ready', 'delivered'];
export const ACTIONS: WorkAction[] = ['replaced', 'repaired', 'painted', 'checked'];
export const FUELS: Exclude<Fuel, ''>[] = ['petrol', 'diesel', 'lpg', 'hybrid', 'electric'];
export const METHODS: PaymentMethod[] = ['cash', 'card', 'transfer'];
export const TEMPLATES: TemplateId[] = ['ready', 'quote', 'service', 'inspection', 'balance'];
export const BODIES: Record<VehicleKind, BodyType[]> = { car: ['sedan', 'hatchback', 'suv', 'van'], motorcycle: ['naked', 'scooter'] };

export type RuleCode =
  | 'notFound'
  | 'badMoney'
  | 'nameRequired'
  | 'templateName'
  | 'templateEmpty'
  | 'customerRequired'
  | 'phoneTaken'
  | 'vehicleRequired'
  | 'plateTaken'
  | 'openOrder'
  | 'archiveFirst'
  | 'customerInUse'
  | 'jobName'
  | 'nextDate'
  | 'discountTooHigh'
  | 'overpaid'
  | 'partName'
  | 'partCount'
  | 'stockShort'
  | 'paymentAmount'
  | 'paymentTooHigh'
  | 'noPrice'
  | 'notBackup'
  | 'newerVersion';

/** Thrown when an action breaks a rule. The interface translates the code. */
export class RuleError extends Error {
  code: RuleCode;
  params: Record<string, string>;
  constructor(code: RuleCode, params: Record<string, string> = {}) {
    super(code);
    this.name = 'RuleError';
    this.code = code;
    this.params = params;
  }
}
const fail = (code: RuleCode, params?: Record<string, string>): never => {
  throw new RuleError(code, params);
};

const text = (v: unknown, max = 500): string =>
  String(v ?? '')
    .trim()
    .slice(0, max);
const isoDate = (v: unknown): string => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : '');
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const money = (v: unknown): number => {
  const n = parseMoney(v);
  return Number.isNaN(n) ? fail('badMoney', { value: text(v, 30) }) : n;
};
const find = <T extends { id: number }>(list: T[], id: number): T => list.find((x) => x.id === id) ?? fail('notFound');

export function emptyDatabase(): Database {
  return {
    version: 1,
    lastId: 0,
    lastOrderNo: 0,
    settings: {
      ready: false,
      locale: 'en',
      currency: 'EUR',
      distance: 'km',
      dialCode: '44',
      shop: 'both',
      name: '',
      contact: '',
      phone: '',
      email: '',
      address: '',
      taxId: '',
      logo: '',
      receiptNote: '',
      theme: 'system',
      bays: 4,
      monthlyTarget: 0,
      hourlyRate: 0,
      templates: { ready: '', quote: '', service: '', inspection: '', balance: '' },
      customTemplates: [],
    },
    customers: [],
    vehicles: [],
    orders: [],
    parts: [],
    movements: [],
  };
}

/** Accepts data read from disk or a backup: fills what is missing, refuses what is foreign. */
export function checkDatabase(input: unknown): Database {
  const v = input as Partial<Database> | null;
  if (!v || typeof v !== 'object' || !Array.isArray(v.vehicles) || !Array.isArray(v.orders) || !Array.isArray(v.customers) || !v.settings)
    return fail('notBackup');
  if (Number(v.version) > 1) return fail('newerVersion');
  const base = emptyDatabase();
  const max = (list: object[], key: string) =>
    list.reduce((m: number, x) => Math.max(m, Number((x as Record<string, unknown>)[key]) || 0), 0);
  return {
    version: 1,
    ...(v.demo ? { demo: true } : {}),
    settings: { ...base.settings, ...v.settings, templates: { ...base.settings.templates, ...v.settings.templates } },
    customers: v.customers,
    vehicles: v.vehicles,
    orders: v.orders,
    parts: v.parts ?? [],
    movements: v.movements ?? [],
    lastId: Math.max(
      Number(v.lastId) || 0,
      max(v.customers, 'id'),
      max(v.vehicles, 'id'),
      max(v.orders, 'id'),
      max(v.parts ?? [], 'id'),
      max(v.movements ?? [], 'id'),
      ...v.orders.map((o) => max(o.payments ?? [], 'id')),
    ),
    lastOrderNo: Math.max(Number(v.lastOrderNo) || 0, max(v.orders, 'no')),
  };
}

export interface CustomerInput {
  id?: number;
  name?: string;
  phone?: string;
  email?: string;
  note?: string;
}
export interface VehicleInput extends Partial<Omit<Vehicle, 'id' | 'year' | 'customerId'>> {
  id?: number;
  year?: number | string | null;
  customerId?: number | null;
  /** Used when no registered customer was picked. */
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  /** Also hand earlier orders to the new owner. Off by default: a sold vehicle leaves its debts behind. */
  moveHistory?: boolean;
}
export interface WorkItemInput {
  zone: string;
  job?: string;
  name?: string;
  action: WorkAction;
  note?: string;
  partId?: number | null;
  partQty?: number | string;
  parts?: number | string;
  labour?: number | string;
  photo?: string;
}
export type PartInput = Partial<Omit<Part, 'id' | 'stock' | 'minimum' | 'cost' | 'price'>> & {
  id?: number;
  stock?: number | string;
  minimum?: number | string;
  cost?: number | string;
  price?: number | string;
};
export interface OrderInput extends Partial<
  Omit<Order, 'id' | 'items' | 'odometer' | 'nextOdometer' | 'discount' | 'clockStarted' | 'clockSeconds'>
> {
  id?: number;
  vehicleId: number;
  odometer?: number | string | null;
  nextOdometer?: number | string | null;
  discount?: number | string;
  items?: WorkItemInput[];
}
export type SettingsInput = Partial<Omit<Settings, 'ready' | 'monthlyTarget' | 'hourlyRate' | 'bays'>> & {
  monthlyTarget?: number | string;
  hourlyRate?: number | string;
  bays?: number | string;
};

export interface Actions {
  setup: (p: SettingsInput) => void;
  saveSettings: (p: SettingsInput) => void;
  saveCustomer: (p: CustomerInput) => number;
  deleteCustomer: (p: { id: number }) => void;
  saveVehicle: (p: VehicleInput) => number;
  archiveVehicle: (p: { id: number; restore?: boolean }) => void;
  deleteVehicle: (p: { id: number }) => void;
  saveOrder: (p: OrderInput) => number;
  setStatus: (p: { id: number; status: OrderStatus }) => void;
  deleteOrder: (p: { id: number }) => void;
  addPayment: (p: { id: number; amount: number | string; method: PaymentMethod }) => void;
  deletePayment: (p: { id: number; paymentId: number }) => void;
  savePart: (p: PartInput) => number;
  moveStock: (p: { id: number; change: number; reason: MovementReason }) => void;
  deletePart: (p: { id: number }) => void;
  toggleClock: (p: { id: number }) => void;
  resetClock: (p: { id: number }) => void;
  markNotified: (p: { type: 'service' | 'inspection'; id: number; undo?: boolean }) => void;
}
export type ActionName = keyof Actions;
export type ActionInput<A extends ActionName> = Parameters<Actions[A]>[0];
export type ActionResult<A extends ActionName> = ReturnType<Actions[A]>;

function writeSettings(db: Database, p: SettingsInput) {
  const s = db.settings;
  if (p.name !== undefined) s.name = text(p.name, 120);
  if (p.contact !== undefined) s.contact = text(p.contact, 120);
  if (p.phone !== undefined) s.phone = text(p.phone, 40);
  if (p.email !== undefined) s.email = text(p.email, 120);
  if (p.taxId !== undefined) s.taxId = text(p.taxId, 120);
  if (p.address !== undefined) s.address = text(p.address, 1000);
  if (p.receiptNote !== undefined) s.receiptNote = text(p.receiptNote, 1000);
  if (p.logo !== undefined) s.logo = text(p.logo, 3_000_000);
  s.locale = oneOf(LOCALES, p.locale, s.locale);
  s.currency = oneOf(CURRENCIES, p.currency, s.currency);
  s.distance = oneOf<DistanceUnit>(['km', 'mi'], p.distance, s.distance);
  s.shop = oneOf<ShopKind>(['car', 'motorcycle', 'both'], p.shop, s.shop);
  s.theme = oneOf<Theme>(['system', 'light', 'dark'], p.theme, s.theme);
  if (p.dialCode !== undefined) s.dialCode = text(p.dialCode, 6).replace(/\D/g, '') || s.dialCode;
  if (p.bays !== undefined) s.bays = Math.min(99, Math.max(1, parseInteger(p.bays) ?? 1));
  if (p.monthlyTarget !== undefined) s.monthlyTarget = money(p.monthlyTarget);
  if (p.hourlyRate !== undefined) s.hourlyRate = money(p.hourlyRate);
  if (p.templates) for (const id of TEMPLATES) if (p.templates[id] !== undefined) s.templates[id] = text(p.templates[id], 1000);
  if (p.customTemplates) {
    s.customTemplates = p.customTemplates.slice(0, 20).map((t) => {
      const name = text(t.name, 40) || fail('templateName');
      return { id: text(t.id, 40), name, text: text(t.text, 1000) || fail('templateEmpty', { name }) };
    });
  }
  if (!s.name) fail('nameRequired');
}

function writeCustomer(db: Database, p: CustomerInput): number {
  const data = { name: text(p.name, 120), phone: text(p.phone, 40), email: text(p.email, 120), note: text(p.note, 2000) };
  if (!data.name && !data.phone) fail('customerRequired');
  const key = phoneKey(data.phone);
  const same = key.length >= 7 && db.customers.find((c) => c.id !== p.id && phoneKey(c.phone) === key);
  if (same) fail('phoneTaken', { name: same.name || same.phone });
  if (p.id) {
    Object.assign(find(db.customers, p.id), data);
    return p.id;
  }
  const customer: Customer = { id: ++db.lastId, createdAt: today(), ...data };
  db.customers.push(customer);
  return customer.id;
}

/** A picked customer wins, then one with the same phone, then a new one is created. */
function ownerOf(db: Database, p: VehicleInput): number | null {
  if (p.customerId) return find(db.customers, p.customerId).id;
  const key = phoneKey(p.customerPhone);
  const known = key.length >= 7 && db.customers.find((c) => phoneKey(c.phone) === key);
  if (known) return known.id;
  if (!text(p.customerName) && !text(p.customerPhone)) return null;
  return writeCustomer(db, { name: p.customerName, phone: p.customerPhone, email: p.customerEmail });
}

function changeStock(db: Database, part: Part, change: number, reason: MovementReason, orderId: number | null = null) {
  if (!change) return;
  if (part.stock + change < 0) fail('stockShort', { name: part.name, left: String(part.stock) });
  part.stock += change;
  db.movements.push({ id: ++db.lastId, partId: part.id, date: today(), change, reason, orderId });
}
/** Books only the difference between two versions of an order, so saving twice never takes a part twice. */
function bookParts(db: Database, orderId: number, before: Order['items'], after: Order['items']) {
  const delta = new Map<number, number>();
  for (const i of before) if (i.partId) delta.set(i.partId, (delta.get(i.partId) ?? 0) + i.partQty);
  for (const i of after) if (i.partId) delta.set(i.partId, (delta.get(i.partId) ?? 0) - i.partQty);
  for (const [id, change] of delta) {
    const part = db.parts.find((x) => x.id === id);
    if (part) changeStock(db, part, change, change < 0 ? 'used' : 'returned', orderId);
  }
}

const actions: { [A in ActionName]: (db: Database, p: ActionInput<A>) => ActionResult<A> } = {
  setup(db, p) {
    writeSettings(db, p);
    db.settings.ready = true;
  },
  saveSettings: writeSettings,
  saveCustomer: writeCustomer,
  deleteCustomer(db, { id }) {
    find(db.customers, id);
    if (db.vehicles.some((v) => v.customerId === id) || db.orders.some((o) => o.customerId === id)) fail('customerInUse');
    db.customers = db.customers.filter((c) => c.id !== id);
  },

  saveVehicle(db, p) {
    const kind = oneOf<VehicleKind>(['car', 'motorcycle'], p.kind, 'car');
    const plate = text(p.plate, 20).toUpperCase().replace(/İ/g, 'I');
    if (!plate && !p.customerId && !text(p.customerName)) fail('vehicleRequired');
    const key = plateKey(plate);
    const same = key && db.vehicles.find((v) => v.id !== p.id && plateKey(v.plate) === key);
    if (same) fail('plateTaken', { plate: same.plate });
    const customerId = ownerOf(db, p);
    const data = {
      customerId,
      kind,
      body: oneOf(BODIES[kind], p.body, BODIES[kind][0]),
      plate,
      make: text(p.make, 60),
      model: text(p.model, 80),
      year: parseInteger(p.year),
      engine: text(p.engine, 20),
      fuel: oneOf<Fuel>(['', ...FUELS], p.fuel, ''),
      vin: text(p.vin, 40),
      engineNo: text(p.engineNo, 40),
      inspectionDate: isoDate(p.inspectionDate),
      note: text(p.note, 2000),
    };
    if (p.id) {
      const vehicle = find(db.vehicles, p.id);
      if (vehicle.customerId !== customerId && (p.moveHistory || !vehicle.customerId)) {
        for (const o of db.orders) if (o.vehicleId === vehicle.id) o.customerId = customerId;
      }
      Object.assign(vehicle, data);
      return p.id;
    }
    const id = ++db.lastId;
    db.vehicles.push({ id, createdAt: today(), archivedAt: '', inspectionNotified: '', ...data });
    return id;
  },
  /** Archiving keeps the vehicle, its history and its owner. It only leaves the daily lists. */
  archiveVehicle(db, { id, restore }) {
    const vehicle = find(db.vehicles, id);
    if (!restore && db.orders.some((o) => o.vehicleId === id && o.status !== 'delivered')) fail('openOrder');
    vehicle.archivedAt = restore ? '' : today();
  },
  deleteVehicle(db, { id }) {
    const vehicle = find(db.vehicles, id);
    if (!vehicle.archivedAt && db.orders.some((o) => o.vehicleId === id)) fail('archiveFirst');
    db.vehicles = db.vehicles.filter((v) => v.id !== id);
    db.orders = db.orders.filter((o) => o.vehicleId !== id);
  },

  saveOrder(db, p) {
    const vehicle = find(db.vehicles, p.vehicleId);
    const data = {
      vehicleId: vehicle.id,
      date: isoDate(p.date) || today(),
      odometer: parseInteger(p.odometer),
      complaint: text(p.complaint, 2000),
      note: text(p.note, 2000),
      status: oneOf(STATUSES, p.status, 'waiting'),
      nextDate: isoDate(p.nextDate),
      nextOdometer: parseInteger(p.nextOdometer),
      discount: money(p.discount),
      items: (p.items ?? []).map((i) => {
        const job = text(i.job, 40);
        const part = i.partId ? db.parts.find((x) => x.id === i.partId) : undefined;
        const old = i.partId && !part ? db.orders.find((o) => o.id === p.id)?.items.find((x) => x.partId === i.partId) : undefined;
        return {
          zone: text(i.zone, 40),
          job,
          name: text(i.name, 120) || (job ? '' : fail('jobName')),
          action: oneOf(ACTIONS, i.action, 'checked'),
          note: text(i.note, 500),
          partId: part?.id ?? old?.partId ?? null,
          partName: part?.name ?? old?.partName ?? '',
          partQty: part || old ? Math.max(1, parseInteger(i.partQty) ?? 1) : 0,
          parts: money(i.parts),
          labour: money(i.labour),
          photo: text(i.photo, 9_000_000),
        };
      }),
    };
    if (data.nextDate && data.nextDate <= data.date) fail('nextDate');
    if (data.discount > data.items.reduce((t, i) => t + i.parts + i.labour, 0)) fail('discountTooHigh');
    if (p.id) {
      const order = find(db.orders, p.id);
      if (orderDue({ ...order, ...data }) < 0) fail('overpaid');
      bookParts(db, order.id, order.items, data.items);
      Object.assign(order, data);
      return p.id;
    }
    const id = ++db.lastId;
    db.orders.push({
      id,
      no: ++db.lastOrderNo,
      customerId: vehicle.customerId,
      payments: [],
      nextNotified: '',
      clockStarted: '',
      clockSeconds: 0,
      ...data,
    });
    bookParts(db, id, [], data.items);
    vehicle.archivedAt = '';
    return id;
  },
  setStatus(db, { id, status }) {
    const order = find(db.orders, id);
    order.status = oneOf(STATUSES, status, order.status);
    // A finished car cannot keep the clock running.
    if (order.clockStarted && (status === 'ready' || status === 'delivered')) actions.toggleClock(db, { id });
  },
  /** An order opened by mistake gives its parts back to the shelf. */
  deleteOrder(db, { id }) {
    bookParts(db, id, find(db.orders, id).items, []);
    db.orders = db.orders.filter((o) => o.id !== id);
  },
  addPayment(db, { id, amount, method }) {
    const order = find(db.orders, id);
    const value = money(amount);
    if (value <= 0) fail('paymentAmount');
    if (value > orderDue(order)) fail(orderTotal(order) ? 'paymentTooHigh' : 'noPrice');
    order.payments.push({ id: ++db.lastId, date: today(), amount: value, method: oneOf(METHODS, method, 'cash') });
  },
  deletePayment(db, { id, paymentId }) {
    const order = find(db.orders, id);
    order.payments = order.payments.filter((x) => x.id !== paymentId);
  },
  savePart(db, p) {
    const data = {
      name: text(p.name, 120) || fail('partName'),
      sku: text(p.sku, 60),
      supplier: text(p.supplier, 120),
      location: text(p.location, 60),
      minimum: parseInteger(p.minimum) ?? 0,
      cost: money(p.cost),
      price: money(p.price),
      note: text(p.note, 1000),
    };
    const stock = parseInteger(p.stock) ?? 0;
    if (p.id) {
      const part = find(db.parts, p.id);
      Object.assign(part, data);
      changeStock(db, part, stock - part.stock, 'correction');
      return p.id;
    }
    const part: Part = { id: ++db.lastId, stock: 0, ...data };
    db.parts.push(part);
    changeStock(db, part, stock, 'opening');
    return part.id;
  },
  moveStock(db, { id, change, reason }) {
    if (!Number.isInteger(change) || !change) fail('partCount');
    changeStock(db, find(db.parts, id), change, reason);
  },
  /** Orders keep the name of a part that is deleted; only the shelf forgets it. */
  deletePart(db, { id }) {
    find(db.parts, id);
    db.parts = db.parts.filter((x) => x.id !== id);
    db.movements = db.movements.filter((m) => m.partId !== id);
  },
  toggleClock(db, { id }) {
    const order = find(db.orders, id);
    if (order.clockStarted) {
      order.clockSeconds += Math.max(0, Math.round((Date.now() - Date.parse(order.clockStarted)) / 1000));
      order.clockStarted = '';
    } else {
      order.clockStarted = new Date().toISOString();
      if (order.status === 'waiting') order.status = 'working';
    }
  },
  resetClock(db, { id }) {
    const order = find(db.orders, id);
    order.clockStarted = '';
    order.clockSeconds = 0;
  },
  /** The announced date is stored, so moving the date reopens the reminder by itself. */
  markNotified(db, { type, id, undo }) {
    if (type === 'inspection') {
      const vehicle = find(db.vehicles, id);
      vehicle.inspectionNotified = undo ? '' : vehicle.inspectionDate;
    } else {
      const order = find(db.orders, id);
      order.nextNotified = undo ? '' : order.nextDate;
    }
  },
};

export const isAction = (name: string): name is ActionName => Object.hasOwn(actions, name);

/** Works on a copy: when a rule fails, the previous data is untouched. */
export function apply<A extends ActionName>(db: Database, name: A, input: ActionInput<A>): { db: Database; result: ActionResult<A> } {
  const next = structuredClone(db);
  const result = actions[name](next, input);
  return { db: next, result };
}
