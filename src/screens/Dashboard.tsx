import { useMemo } from 'react';
import { useApp } from '../app';
import type { Route } from '../app';
import { daysUntil, orderTotal, today } from '../core/format';
import { clockSeconds, dashboard, newestFirst, niceCeil, reminders } from '../core/selectors';
import type { OrderStatus, OrderView } from '../core/types';
import type { MessageKey } from '../i18n';
import { ColumnChart, RankBars } from '../ui/Bars';
import { Gauge, Odometer } from '../ui/Gauge';
import { Icon } from '../ui/icons';
import type { IconName } from '../ui/icons';
import { PageHead, Plate, useDue } from '../ui/kit';

const NEXT: Record<Exclude<OrderStatus, 'delivered'>, OrderStatus> = { waiting: 'working', working: 'ready', ready: 'delivered' };

function JobCard({ order }: { order: OrderView }) {
  const { t, f, job, go, run } = useApp();
  const { vehicle: v, status } = order;
  if (status === 'delivered') return null;
  const total = orderTotal(order);
  return (
    <article className="card">
      <button className="card-open" onClick={() => go({ page: 'job', id: order.id })}>
        <span className="card-top">
          <Plate>{v.plate}</Plate>
          {order.clockStarted && (
            <span className="running-tag">
              <Icon name="clock" size={16} /> {Math.floor(clockSeconds(order) / 60)}′
            </span>
          )}
        </span>
        <b>
          {v.make} {v.model}
        </b>
        <span className="muted">{v.customer?.name}</span>
        {(order.complaint || order.items.length > 0) && (
          <span className="card-text">{order.complaint || order.items.map(job).join(', ')}</span>
        )}
      </button>
      <footer>
        <strong>{total ? f.money(total) : <span className="muted">{t('noPrice')}</span>}</strong>
        <button onClick={() => run('setStatus', { id: order.id, status: NEXT[status] })}>{t(`move.${status}`)}</button>
      </footer>
    </article>
  );
}

export default function Dashboard() {
  const { db, t, f, job, go, open } = useApp();
  const due = useDue();
  const s = useMemo(() => dashboard(db), [db]);
  const upcoming = useMemo(
    () =>
      reminders(db)
        .filter((r) => !r.notified && daysUntil(r.date) <= 30)
        .slice(0, 5),
    [db],
  );
  const { bays } = db.settings;
  // The load dial always ends a little past "full", the part past it is the red zone.
  const loadMarks = bays <= 6 ? Math.ceil(bays * 1.25) : 5;
  const loadMax = bays <= 6 ? loadMarks : niceCeil(bays * 1.2);
  const takenMax = niceCeil(Math.max(s.target * 1.2, s.takenMonth)) || 1000;
  const unit = takenMax >= 1e6 ? 1e6 : takenMax >= 1000 ? 1000 : 1;
  const takenMarks = [8, 6, 5, 10].find((n) => (takenMax / n) % (10 ** Math.floor(Math.log10(takenMax)) / 4) === 0) ?? 5;

  const lights: { key: MessageKey; icon: IconName; count: number; tone: 'warn' | 'bad' | 'good'; to: Route }[] = [
    { key: 'light.overdue', icon: 'wrench', count: s.overdue, tone: 'bad', to: { page: 'reminders' } },
    { key: 'light.unpaid', icon: 'coins', count: s.unpaidOrders, tone: 'bad', to: { page: 'jobs', tab: 'unpaid' } },
    { key: 'light.lowParts', icon: 'parts', count: s.lowParts, tone: 'warn', to: { page: 'parts', tab: 'reorder' } },
    { key: 'light.pickup', icon: 'key', count: s.ready, tone: 'good', to: { page: 'jobs' } },
    { key: 'light.clock', icon: 'clock', count: s.running, tone: 'good', to: { page: 'jobs' } },
  ];
  const board = (['waiting', 'working', 'ready'] as const).map((status) => ({
    status,
    orders: db.orders.filter((o) => o.status === status).sort(newestFirst),
  }));

  return (
    <>
      <PageHead title={t('dash.title')} sub={f.longDate(today())} />
      {!db.vehicles.length && (
        <section className="start">
          <div>
            <h2>{t('dash.firstTitle')}</h2>
            <p>{t('dash.firstText')}</p>
          </div>
          <button className="primary" onClick={() => open({ type: 'vehicle', onSaved: (id) => go({ page: 'job', vehicle: id }) })}>
            {t('vehicles.add')}
          </button>
          <button onClick={() => go({ page: 'help' })}>{t('nav.help')}</button>
        </section>
      )}

      <section className="cluster">
        <div className="cluster-dials">
          <Gauge
            value={s.working}
            max={loadMax}
            marks={loadMarks}
            minor={bays <= 6 ? 1 : 4}
            zones={[{ from: bays, to: loadMax, tone: 'bad' }]}
            format={(n) => f.number(Math.round(n * 10) / 10)}
            title={t('dash.load')}
            reading={`${Math.round(s.loadPercent)}%`}
            detail={t('dash.loadOf', { a: s.working, b: bays })}
            label={`${t('dash.load')}: ${t('dash.loadOf', { a: s.working, b: bays })}`}
          />
          <Gauge
            size="large"
            value={s.takenMonth}
            max={takenMax}
            marks={takenMarks}
            zones={[{ from: s.target, to: takenMax, tone: 'good' }]}
            format={(n) => f.number(Math.round((n / unit) * 100) / 100)}
            scale={unit > 1 ? `×${f.number(unit)}` : undefined}
            title={t('dash.taken')}
            reading={f.money(s.takenMonth)}
            detail={s.target > 0 && t('dash.target', { v: f.money(s.target) })}
            label={`${t('dash.taken')}: ${f.money(s.takenMonth)}. ${t('dash.target', { v: f.money(s.target) })}`}
          />
          <Gauge
            value={s.paidPercent}
            max={100}
            marks={5}
            minor={3}
            zones={[{ from: 0, to: 60, tone: 'bad' }]}
            format={String}
            title={t('dash.paid')}
            reading={s.paidPercent === null ? '–' : `${Math.round(s.paidPercent)}%`}
            detail={s.paidPercent === null ? t('dash.noBills') : t('dash.paidHint')}
            label={`${t('dash.paid')}: ${s.paidPercent === null ? t('dash.noBills') : `${Math.round(s.paidPercent)}%`}`}
          />
        </div>
        <ul className="lights">
          {lights.map((l) => (
            <li key={l.key}>
              <button className={l.count ? `light on tone-${l.tone}` : 'light'} onClick={() => go(l.to)}>
                <Icon name={l.icon} size={24} />
                <span>{t(l.key)}</span>
                <b>{l.count}</b>
              </button>
            </li>
          ))}
        </ul>
        <dl className="cluster-facts">
          <div>
            <dt>{t('dash.today')}</dt>
            <dd>{f.money(s.takenToday)}</dd>
          </div>
          <div>
            <dt>{t('dash.completed')}</dt>
            <dd>
              <Odometer value={s.delivered} label={t('dash.completed')} />
            </dd>
          </div>
          <div>
            <dt>{t('dash.due')}</dt>
            <dd>{f.money(s.due)}</dd>
          </div>
        </dl>
      </section>

      <section className="block">
        <h2>{t('dash.board')}</h2>
        <div className="board">
          {board.map(({ status, orders }) => (
            <section key={status} className={`lane lane-${status}`}>
              <h3>
                {t(`status.${status}`)} <span>{orders.length}</span>
              </h3>
              {orders.map((o) => (
                <JobCard key={o.id} order={o} />
              ))}
              {!orders.length && <p className="lane-empty">{t('dash.emptyColumn')}</p>}
            </section>
          ))}
        </div>
      </section>

      <div className="panels">
        <section className="panel">
          <h2>{t('dash.months')}</h2>
          <ColumnChart
            label={t('dash.months')}
            columns={s.months.map((m, i) => ({
              key: m.month,
              label: f.month(m.month),
              value: m.amount,
              text: f.money(m.amount),
              strong: i === 5,
            }))}
          />
        </section>
        <section className="panel">
          <h2>{t('dash.topJobs')}</h2>
          {s.topJobs.length ? (
            <RankBars label={t('dash.topJobs')} rows={s.topJobs.map((j) => ({ key: j.key, name: job(j.item), value: j.count }))} />
          ) : (
            <p className="muted">{t('job.noItems')}</p>
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>{t('dash.upcoming')}</h2>
            <button className="link" onClick={() => go({ page: 'reminders' })}>
              {t('all')}
            </button>
          </div>
          {upcoming.length ? (
            <ul className="upcoming">
              {upcoming.map((r) => (
                <li key={r.type + r.id}>
                  <button onClick={() => go({ page: 'vehicle', id: r.vehicle.id })}>
                    <Plate>{r.vehicle.plate}</Plate>
                    <span>{t(`reminder.${r.type}`)}</span>
                    <span className={`due ${due(r.date).tone}`}>{due(r.date).text}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{t('dash.noUpcoming')}</p>
          )}
        </section>
      </div>
    </>
  );
}
