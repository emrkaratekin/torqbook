/**
 * Wear forecast: how much of the usual service life of a part is used up, from the last
 * time this shop replaced it. Intervals are common workshop guidelines, not the
 * manufacturer's schedule, and the interface says so.
 */
import { addDays, addMonths, daysUntil, today } from './format';
import type { DistanceUnit, Order, Vehicle, VehicleKind } from './types';

interface Interval {
  zone: string;
  job: string;
  km?: number;
  months: number;
  /** Jobs that renew the part as well. */
  also?: string[];
}
export const INTERVALS: Record<VehicleKind, Interval[]> = {
  car: [
    { zone: 'engine', job: 'engineOil', km: 15_000, months: 12 },
    { zone: 'engine', job: 'sparkPlugs', km: 60_000, months: 48 },
    { zone: 'engine', job: 'timingBelt', km: 100_000, months: 72 },
    { zone: 'intake', job: 'airFilter', km: 30_000, months: 24 },
    { zone: 'interior', job: 'cabinFilter', km: 15_000, months: 12 },
    { zone: 'cooling', job: 'coolant', km: 100_000, months: 60 },
    { zone: 'gearbox', job: 'gearOil', km: 80_000, months: 72 },
    { zone: 'fuelSystem', job: 'fuelFilter', km: 40_000, months: 36 },
    { zone: 'electrics', job: 'battery', months: 60 },
    { zone: 'frontBrake', job: 'pads', km: 40_000, months: 60 },
    { zone: 'rearBrake', job: 'pads', km: 60_000, months: 72 },
    { zone: 'frontBrake', job: 'brakeFluid', months: 24 },
    { zone: 'frontWheel', job: 'tyre', km: 45_000, months: 72 },
    { zone: 'rearWheel', job: 'tyre', km: 45_000, months: 72 },
  ],
  motorcycle: [
    { zone: 'engine', job: 'engineOil', km: 6_000, months: 12 },
    { zone: 'engine', job: 'sparkPlugs', km: 12_000, months: 24 },
    { zone: 'intake', job: 'airFilter', km: 12_000, months: 24 },
    { zone: 'cooling', job: 'coolant', km: 40_000, months: 36 },
    { zone: 'clutch', job: 'cvtBelt', km: 20_000, months: 36 },
    { zone: 'drive', job: 'chain', km: 25_000, months: 48, also: ['chainKit'] },
    { zone: 'electrics', job: 'battery', months: 48 },
    { zone: 'fork', job: 'forkOil', km: 20_000, months: 24 },
    { zone: 'frontBrake', job: 'pads', km: 15_000, months: 36 },
    { zone: 'rearBrake', job: 'pads', km: 15_000, months: 36 },
    { zone: 'frontBrake', job: 'brakeFluid', months: 24 },
    { zone: 'frontWheel', job: 'tyre', km: 15_000, months: 60 },
    { zone: 'rearWheel', job: 'tyre', km: 10_000, months: 60 },
  ],
};

export type WearLevel = 'good' | 'soon' | 'due';
export const WEAR_COLOR: Record<WearLevel, string> = { good: '#1f9460', soon: '#d99a12', due: '#d1341a' };
export interface Wear {
  zone: string;
  job: string;
  /** Share of the usual life used up, capped at 100. */
  percent: number;
  level: WearLevel;
  replaced: string;
  /** Expected day the part reaches the end of its usual life. */
  due: string;
}
export interface WearReport {
  parts: Wear[];
  zones: Record<string, WearLevel>;
  /** Odometer estimated for today, or null when no reading exists. */
  odometer: number | null;
  perDay: number | null;
}

const KM_PER_MILE = 1.609344;

export function wearReport(vehicle: Pick<Vehicle, 'id' | 'kind'>, orders: Order[], unit: DistanceUnit, now = today()): WearReport {
  const history = orders.filter((o) => o.vehicleId === vehicle.id).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const readings = history.flatMap((o) => (o.odometer === null ? [] : [{ date: o.date, value: o.odometer }]));
  const first = readings[0];
  const last = readings.at(-1);
  const span = first && last ? daysUntil(last.date, first.date) : 0;
  const perDay = first && last && span >= 30 && last.value > first.value ? (last.value - first.value) / span : null;
  const odometer = last ? Math.round(last.value + (perDay ?? 0) * Math.max(0, daysUntil(now, last.date))) : null;

  const parts = INTERVALS[vehicle.kind].flatMap((i): Wear[] => {
    const jobs = [i.job, ...(i.also ?? [])];
    const order = history.findLast((o) => o.items.some((x) => x.zone === i.zone && x.action === 'replaced' && jobs.includes(x.job)));
    if (!order) return [];
    const limitDate = addMonths(order.date, i.months);
    const byTime = daysUntil(now, order.date) / Math.max(1, daysUntil(limitDate, order.date));
    let byDistance = 0;
    let due = limitDate;
    if (i.km && order.odometer !== null && odometer !== null) {
      const life = unit === 'mi' ? i.km / KM_PER_MILE : i.km;
      byDistance = (odometer - order.odometer) / life;
      if (perDay) {
        const day = addDays(now, Math.min(20_000, Math.round((life - (odometer - order.odometer)) / perDay)));
        if (day < due) due = day;
      }
    }
    const percent = Math.min(100, Math.max(0, Math.round(Math.max(byTime, byDistance) * 100)));
    return [
      { zone: i.zone, job: i.job, percent, level: percent >= 90 ? 'due' : percent >= 65 ? 'soon' : 'good', replaced: order.date, due },
    ];
  });
  parts.sort((a, b) => b.percent - a.percent);
  const zones: Record<string, WearLevel> = {};
  for (const p of parts) zones[p.zone] ??= p.level;
  return { parts, zones, odometer, perDay };
}
