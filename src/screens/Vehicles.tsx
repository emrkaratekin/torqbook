import { lazy, Suspense, useMemo, useState } from 'react';
import { useApp } from '../app';
import { orderDue, orderTotal } from '../core/format';
import { newestFirst, visits } from '../core/selectors';
import type { OrderView, VehicleKind, VehicleView, WorkAction } from '../core/types';
import { WEAR_COLOR, wearReport } from '../core/wear';
import { ACTION_COLOR, heavier, ZONES } from '../core/zones';
import type { Layer } from '../core/zones';
import { LevelBar } from '../ui/Bars';
import { Icon } from '../ui/icons';
import { Choice, Empty, LIMIT, ListCut, PageHead, Plate, SearchBox, Status, useDue } from '../ui/kit';
import { matchesVehicle } from './Jobs';
import { suggestTemplate } from './MessageDialog';

const Stage = lazy(() => import('../three/Stage'));

export function VisitRow({ order: o, no }: { order: OrderView; no: number }) {
  const { t, f, job, go } = useApp();
  const due = orderDue(o);
  return (
    <li>
      <button className="row" onClick={() => go({ page: 'job', id: o.id })}>
        <span className="visit">{t('visit', { n: no })}</span>
        <span className="row-date">
          {f.date(o.date)}
          {o.odometer !== null && <small>{f.distance(o.odometer)}</small>}
        </span>
        <span className="row-main">
          <b>{o.items.map(job).join(', ') || o.complaint || t('job.noItems')}</b>
        </span>
        <Status value={o.status} />
        <span className="amount">
          <b>{f.money(orderTotal(o))}</b>
          {due > 0 && (
            <small className="late">
              {t('job.due')} {f.money(due)}
            </small>
          )}
        </span>
      </button>
    </li>
  );
}

type Tab = 'inShop' | 'registered' | 'archived';
export default function Vehicles() {
  const { db, t, f, count, go, open } = useApp();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<VehicleKind | 'all'>('all');
  const info = useMemo(() => {
    const map = new Map<number, { visits: number; open?: OrderView; last: string }>();
    for (const o of db.orders) {
      const i = map.get(o.vehicleId) ?? { visits: 0, last: '' };
      i.visits++;
      if (o.status !== 'delivered') i.open = o;
      if (o.date > i.last) i.last = o.date;
      map.set(o.vehicleId, i);
    }
    return map;
  }, [db.orders]);
  const place = (v: VehicleView): Tab => (v.archivedAt ? 'archived' : info.get(v.id)?.open ? 'inShop' : 'registered');
  const pool = db.vehicles.filter((v) => kind === 'all' || v.kind === kind);
  const size = (tab: Tab) => pool.filter((v) => place(v) === tab).length;
  const [tab, setTab] = useState<Tab>(() => (size('inShop') ? 'inShop' : 'registered'));
  const searching = query.trim() !== '';
  const list = pool
    .filter((v) => (searching ? matchesVehicle(v, query) : place(v) === tab))
    .sort((a, b) => (info.get(b.id)?.last ?? b.createdAt).localeCompare(info.get(a.id)?.last ?? a.createdAt) || b.id - a.id);
  return (
    <>
      <PageHead title={t('nav.vehicles')}>
        <button className="primary" onClick={() => open({ type: 'vehicle', onSaved: (id) => go({ page: 'vehicle', id }) })}>
          <Icon name="plus" size={18} /> {t('vehicles.add')}
        </button>
      </PageHead>
      <div className="filters">
        <Choice<Tab>
          label={t('nav.vehicles')}
          value={searching ? null : tab}
          onChange={(v) => {
            setQuery('');
            setTab(v);
          }}
          options={(['inShop', 'registered', 'archived'] as const).map((k) => [k, `${t(`vehicles.${k}`)} ${size(k)}`] as const)}
        />
        {db.settings.shop === 'both' && (
          <Choice<VehicleKind | 'all'>
            label={t('setup.shop')}
            value={kind}
            onChange={setKind}
            options={[
              ['all', t('all')],
              ['car', t('kind.car')],
              ['motorcycle', t('kind.motorcycle')],
            ]}
          />
        )}
        <SearchBox value={query} onChange={setQuery} placeholder={t('searchVehicle')} />
      </div>
      {list.length ? (
        <ul className="rows">
          {list.slice(0, LIMIT).map((v) => {
            const i = info.get(v.id);
            return (
              <li key={v.id}>
                <button className="row" onClick={() => go({ page: 'vehicle', id: v.id })}>
                  <Plate faded={v.archivedAt !== ''}>{v.plate}</Plate>
                  <span className="row-main">
                    <b>
                      {v.make} {v.model} {v.year}
                    </b>
                    <small>{[v.customer?.name, v.customer?.phone].filter(Boolean).join(', ')}</small>
                  </span>
                  {i?.open ? (
                    <Status value={i.open.status} />
                  ) : (
                    <span className="muted">{i ? `${count('visits', i.visits)}, ${f.date(i.last)}` : ''}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>{searching ? t('noMatch') : t('vehicles.empty')}</Empty>
      )}
      <ListCut total={list.length} />
    </>
  );
}

export function VehicleDetail({ vehicle: v }: { vehicle: VehicleView }) {
  const { db, t, f, count, zone: zoneName, job, go, open, run, ask, toast } = useApp();
  const due = useDue();
  const orders = useMemo(() => db.orders.filter((o) => o.vehicleId === v.id).sort(newestFirst), [db.orders, v.id]);
  const visitNo = useMemo(() => visits(db, v.id), [db, v.id]);
  const wear = useMemo(() => wearReport(v, db.orders, db.settings.distance), [v, db.orders, db.settings.distance]);
  const [view, setView] = useState<Layer | 'wear'>(wear.parts.length ? 'wear' : 'mechanical');
  const [zone, setZone] = useState<string | null>(null);
  const colors = useMemo(() => {
    if (view === 'wear') return Object.fromEntries(Object.entries(wear.zones).map(([k, level]) => [k, WEAR_COLOR[level]]));
    // Each zone takes the colour of the latest work done on it.
    const latest: Record<string, WorkAction> = {};
    for (const o of [...orders].reverse()) {
      const visit: Record<string, WorkAction> = {};
      for (const i of o.items) visit[i.zone] = heavier(visit[i.zone], i.action);
      Object.assign(latest, visit);
    }
    return Object.fromEntries(Object.entries(latest).map(([k, a]) => [k, ACTION_COLOR[a]]));
  }, [view, wear, orders]);
  const layer: Layer = view === 'body' ? 'body' : 'mechanical';
  const work = zone ? orders.flatMap((o) => o.items.filter((i) => i.zone === zone).map((item) => ({ item, order: o }))) : [];
  const active = orders.find((o) => o.status !== 'delivered');

  const archive = async () => {
    if (await run('archiveVehicle', { id: v.id })) toast(t('vehicle.archivedToast'));
  };
  const remove = async () => {
    const plate = v.plate || `${v.make} ${v.model}`.trim() || t('noPlate');
    if (
      (await ask({ title: t('vehicle.deleteTitle'), text: t('vehicle.deleteText', { plate, n: orders.length }), confirm: t('delete') })) &&
      (await run('deleteVehicle', { id: v.id }))
    )
      go({ page: 'vehicles' });
  };
  const facts: [string, string | null | false][] = [
    [t('phone'), v.customer?.phone ?? ''],
    [t('vehicle.fuel'), v.fuel && t(`fuel.${v.fuel}`)],
    [t('vehicle.engine'), v.engine],
    [t('vehicle.inspection'), v.inspectionDate && `${f.date(v.inspectionDate)}, ${due(v.inspectionDate).text}`],
    [t('vehicle.vin'), v.vin],
    [t('vehicle.engineNo'), v.engineNo],
    [t('note'), v.note],
  ];
  return (
    <>
      <PageHead
        onBack={() => go({ page: 'vehicles' })}
        title={v.plate || v.customer?.name || t('noPlate')}
        sub={[v.make, v.model, v.year].filter(Boolean).join(' ')}
      >
        {!v.archivedAt &&
          (orders.length ? <button onClick={archive}>{t('vehicle.archive')}</button> : <button onClick={remove}>{t('delete')}</button>)}
        <button onClick={() => open({ type: 'vehicle', vehicle: v })}>{t('edit')}</button>
        <button onClick={() => open({ type: 'message', vehicle: v, orderId: active?.id, template: suggestTemplate(active ?? orders[0]) })}>
          <Icon name="message" size={18} /> {t('job.message')}
        </button>
        <button className="primary" onClick={() => go({ page: 'job', vehicle: v.id })}>
          <Icon name="plus" size={18} /> {t('newJob')}
        </button>
      </PageHead>
      {v.archivedAt && (
        <div className="notice">
          <span>{t('vehicle.archivedNote', { d: f.date(v.archivedAt) })}</span>
          <button onClick={() => run('archiveVehicle', { id: v.id, restore: true })}>{t('vehicle.restore')}</button>
          <button onClick={remove}>{t('delete')}</button>
        </div>
      )}
      <div className="workbench">
        <div className="stage-box">
          <Suspense fallback={<div className="stage-note">{t('stage.loading')}</div>}>
            <Stage body={v.body} layer={layer} selected={zone} colors={colors} onSelect={(z) => setZone(z === zone ? null : z)} />
          </Suspense>
          <div className="stage-tools">
            <Choice<Layer | 'wear'>
              label={t('vehicle.body')}
              value={view}
              onChange={(next) => {
                setView(next);
                if (zone && (ZONES[v.kind][zone].layer === 'body') !== (next === 'body')) setZone(null);
              }}
              options={[
                ['wear', t('view.wear')],
                ['mechanical', t('view.mechanical')],
                ['body', t('view.body')],
              ]}
            />
          </div>
          <ul className="legend">
            {view === 'wear'
              ? (['good', 'soon', 'due'] as const).map((l) => (
                  <li key={l}>
                    <i style={{ background: WEAR_COLOR[l] }} /> {t(`wear.${l}`)}
                  </li>
                ))
              : (['replaced', 'repaired', 'painted', 'checked'] as const).map((a) => (
                  <li key={a}>
                    <i style={{ background: ACTION_COLOR[a] }} /> {t(`action.${a}`)}
                  </li>
                ))}
          </ul>
        </div>
        <div className="side">
          {zone ? (
            <section>
              <div className="panel-head">
                <h2>{zoneName(zone)}</h2>
                <button className="link" onClick={() => setZone(null)}>
                  {t('close')}
                </button>
              </div>
              {work.length ? (
                <ul className="part-history">
                  {work.map(({ item, order }, n) => (
                    <li key={n}>
                      <i style={{ background: ACTION_COLOR[item.action] }} />
                      <span>
                        <b>{job(item)}</b> {t(`action.${item.action}`)}
                        <small>
                          {f.date(order.date)}
                          {order.odometer !== null && `, ${f.distance(order.odometer)}`}
                          {item.note && `. ${item.note}`}
                        </small>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">{t('vehicle.partClean')}</p>
              )}
            </section>
          ) : view === 'wear' ? (
            <section>
              <div className="panel-head">
                <h2>{t('wear.title')}</h2>
                {wear.odometer !== null && <span className="muted">{t('wear.odometer', { v: f.distance(wear.odometer) })}</span>}
              </div>
              {wear.parts.length ? (
                <ul className="wear">
                  {wear.parts.map((p) => (
                    <li key={p.zone + p.job}>
                      <button onClick={() => setZone(p.zone)}>
                        <span>
                          <b>{job({ zone: p.zone, job: p.job, name: '' })}</b> <small>{zoneName(p.zone)}</small>
                        </span>
                        <span className="wear-percent">{p.percent}%</span>
                        <LevelBar
                          percent={p.percent}
                          tone={p.level === 'due' ? 'bad' : p.level === 'soon' ? 'warn' : 'good'}
                          label={`${p.percent}%`}
                        />
                        <small>
                          {t(`wear.${p.level}`)},{' '}
                          {t(p.due < new Date().toISOString().slice(0, 10) ? 'wear.since' : 'wear.until', { d: f.date(p.due) })}
                        </small>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>{t('wear.empty')}</Empty>
              )}
              <p className="muted fine">{t('wear.hint')}</p>
            </section>
          ) : (
            <section>
              <h2>{t('vehicle.info')}</h2>
              <dl className="facts">
                {v.customer && (
                  <div>
                    <dt>{t('vehicle.owner')}</dt>
                    <dd>
                      <button className="link" onClick={() => go({ page: 'customer', id: v.customer?.id })}>
                        {v.customer.name || v.customer.phone}
                      </button>
                    </dd>
                  </div>
                )}
                {facts
                  .filter(([, value]) => value)
                  .map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
              </dl>
              <p className="muted">{t('vehicle.partHint')}</p>
            </section>
          )}
        </div>
      </div>
      <section className="block">
        <h2>
          {t('vehicle.history')} {orders.length > 0 && <small>{count('visits', orders.length)}</small>}
        </h2>
        {orders.length ? (
          <ul className="rows">
            {orders.map((o) => (
              <VisitRow key={o.id} order={o} no={visitNo.get(o.id) ?? 0} />
            ))}
          </ul>
        ) : (
          <Empty>{t('vehicle.noHistory')}</Empty>
        )}
      </section>
    </>
  );
}
