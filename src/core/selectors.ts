import { addMonths, daysUntil, orderDue, orderTotal, round, searchKey, today } from './format';
import type { Customer, Database, OrderView, Part, VehicleKind, VehicleView, View, WorkItem } from './types';

/** Joins customers onto vehicles and orders once, so screens never have to look them up. */
export function toView(db: Database): View {
  const customers = new Map(db.customers.map((c) => [c.id, c]));
  const owner = (id: number | null) => (id === null ? null : (customers.get(id) ?? null));
  const vehicles = db.vehicles.map((v): VehicleView => ({ ...v, customer: owner(v.customerId) }));
  const byId = new Map(vehicles.map((v) => [v.id, v]));
  const orders = db.orders.flatMap((o): OrderView[] => {
    const v = byId.get(o.vehicleId);
    if (!v) return [];
    return [{ ...o, vehicle: v.customerId === o.customerId ? v : { ...v, customerId: o.customerId, customer: owner(o.customerId) } }];
  });
  return { ...db, vehicles, orders };
}

export const newestFirst = (a: OrderView, b: OrderView): number => b.date.localeCompare(a.date) || b.id - a.id;

/** Which visit of the vehicle each order is: Map(orderId -> 1, 2, 3…). */
export const visits = (db: View, vehicleId: number): Map<number, number> =>
  new Map(
    db.orders
      .filter((o) => o.vehicleId === vehicleId)
      .sort((a, b) => newestFirst(b, a))
      .map((o, i) => [o.id, i + 1]),
  );

export const isLow = (p: Part): boolean => p.stock <= p.minimum;
/** How full the shelf is against a comfortable level of three times the minimum, 0-100. */
export const stockLevel = (p: Part): number => Math.min(100, (p.stock / Math.max(1, p.minimum * 3)) * 100);
export const reorderQty = (p: Part): number => Math.max(1, p.minimum * 3 - p.stock);

export interface PriceHint {
  parts: number;
  labour: number;
  count: number;
}
/** What the shop charged for the same job on the same kind of vehicle, averaged over its last five times. */
export function priceHint(
  db: View,
  kind: VehicleKind,
  zone: string,
  item: Pick<WorkItem, 'job' | 'name' | 'action'>,
  exceptOrder?: number,
): PriceHint | null {
  const name = searchKey(item.name);
  const past = [...db.orders]
    .filter((o) => o.id !== exceptOrder && o.vehicle.kind === kind)
    .sort(newestFirst)
    .flatMap((o) => o.items)
    .filter(
      (i) =>
        i.zone === zone &&
        i.action === item.action &&
        (item.job ? i.job === item.job : searchKey(i.name) === name) &&
        i.parts + i.labour > 0,
    )
    .slice(0, 5);
  if (!past.length) return null;
  const mean = (key: 'parts' | 'labour') => round(past.reduce((t, i) => t + i[key], 0) / past.length);
  return { parts: mean('parts'), labour: mean('labour'), count: past.length };
}

export const clockSeconds = (o: Pick<OrderView, 'clockSeconds' | 'clockStarted'>, now = Date.now()): number =>
  o.clockSeconds + (o.clockStarted ? Math.max(0, Math.round((now - Date.parse(o.clockStarted)) / 1000)) : 0);

export interface Reminder {
  type: 'service' | 'inspection';
  /** Order id for a service, vehicle id for an inspection. */
  id: number;
  vehicle: VehicleView;
  date: string;
  odometer: number | null;
  notified: boolean;
}
export function reminders(db: View): Reminder[] {
  const list: Reminder[] = [];
  for (const vehicle of db.vehicles) {
    if (vehicle.archivedAt) continue;
    const order = db.orders.filter((o) => o.vehicleId === vehicle.id && o.nextDate).sort(newestFirst)[0];
    if (order)
      list.push({
        type: 'service',
        id: order.id,
        vehicle,
        date: order.nextDate,
        odometer: order.nextOdometer,
        notified: order.nextNotified === order.nextDate,
      });
    if (vehicle.inspectionDate) {
      list.push({
        type: 'inspection',
        id: vehicle.id,
        vehicle,
        date: vehicle.inspectionDate,
        odometer: null,
        notified: vehicle.inspectionNotified === vehicle.inspectionDate,
      });
    }
  }
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

export interface CustomerSummary extends Customer {
  vehicles: VehicleView[];
  orderCount: number;
  billed: number;
  due: number;
  last: string;
  active: boolean;
}
export function customerSummaries(db: View): CustomerSummary[] {
  const map = new Map(db.customers.map((c) => [c.id, { ...c, vehicles: [] as VehicleView[], orderCount: 0, billed: 0, due: 0, last: '' }]));
  for (const v of db.vehicles) if (v.customerId !== null) map.get(v.customerId)?.vehicles.push(v);
  for (const o of db.orders) {
    const c = o.customerId === null ? undefined : map.get(o.customerId);
    if (!c) continue;
    c.orderCount++;
    c.billed = round(c.billed + orderTotal(o));
    c.due = round(c.due + orderDue(o));
    if (o.date > c.last) c.last = o.date;
  }
  return [...map.values()]
    .map((c) => ({ ...c, active: c.vehicles.some((v) => !v.archivedAt) || c.due > 0 || (!c.vehicles.length && !c.orderCount) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Rounds up to 1, 2, 2.5 or 5 times a power of ten, so a dial gets readable numbers. */
export function niceCeil(n: number): number {
  if (n <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 2.5, 5, 10].find((s) => s * p >= n * 0.9999) ?? 10) * p;
}

export interface MonthPoint {
  month: string;
  amount: number;
}
export interface DashboardStats {
  open: number;
  waiting: number;
  working: number;
  ready: number;
  delivered: number;
  loadPercent: number;
  takenToday: number;
  takenMonth: number;
  target: number;
  billed90: number;
  paid90: number;
  /** Share of what was billed in the last 90 days that has been paid, 0–100. Null when nothing was billed. */
  paidPercent: number | null;
  due: number;
  overdue: number;
  unpaidOrders: number;
  readyLong: number;
  lowParts: number;
  running: number;
  months: MonthPoint[];
  topJobs: { key: string; item: OrderView['items'][number]; count: number }[];
}
export function dashboard(db: View): DashboardStats {
  const now = today();
  const month = now.slice(0, 7);
  const count = (s: string) => db.orders.filter((o) => o.status === s).length;
  const payments = db.orders.flatMap((o) => o.payments);
  const sum = (list: { amount: number }[]) => round(list.reduce((t, p) => t + p.amount, 0));
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(`${month}-01`, i - 5).slice(0, 7);
    return { month: m, amount: sum(payments.filter((p) => p.date.startsWith(m))) };
  });
  const recent = db.orders.filter((o) => daysUntil(o.date) >= -90 && orderTotal(o) > 0);
  const billed90 = round(recent.reduce((t, o) => t + orderTotal(o), 0));
  const paid90 = round(billed90 - recent.reduce((t, o) => t + orderDue(o), 0));
  const working = count('working');
  const jobs = new Map<string, { key: string; item: OrderView['items'][number]; count: number }>();
  for (const o of db.orders)
    for (const item of o.items) {
      const key = item.job ? `${item.job}:${item.job === 'panel' ? item.zone : ''}` : `~${item.name.toLowerCase()}`;
      const hit = jobs.get(key);
      if (hit) hit.count++;
      else jobs.set(key, { key, item, count: 1 });
    }
  const best = Math.max(0, ...months.slice(0, 5).map((m) => m.amount));
  return {
    waiting: count('waiting'),
    working,
    ready: count('ready'),
    delivered: count('delivered'),
    open: db.orders.filter((o) => o.status !== 'delivered').length,
    loadPercent: (working / db.settings.bays) * 100,
    takenToday: sum(payments.filter((p) => p.date === now)),
    takenMonth: months[5].amount,
    target: db.settings.monthlyTarget || niceCeil(Math.max(best * 1.1, months[5].amount)),
    billed90,
    paid90,
    paidPercent: billed90 ? (paid90 / billed90) * 100 : null,
    due: round(db.orders.reduce((t, o) => t + orderDue(o), 0)),
    overdue: reminders(db).filter((r) => !r.notified && daysUntil(r.date) < 0).length,
    unpaidOrders: db.orders.filter((o) => o.status === 'delivered' && orderDue(o) > 0).length,
    readyLong: db.orders.filter((o) => o.status === 'ready' && daysUntil(o.date) <= -3).length,
    lowParts: db.parts.filter(isLow).length,
    running: db.orders.filter((o) => o.clockStarted).length,
    months,
    topJobs: [...jobs.values()].sort((a, b) => b.count - a.count).slice(0, 5),
  };
}
