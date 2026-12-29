import { useState } from 'react';
import { useApp } from '../app';
import { orderDue, orderPaid, orderTotal, plateKey, searchKey } from '../core/format';
import { newestFirst } from '../core/selectors';
import type { VehicleView } from '../core/types';
import { Icon } from '../ui/icons';
import { Choice, Empty, ExportButton, LIMIT, ListCut, PageHead, Plate, SearchBox, Status } from '../ui/kit';

export function matchesVehicle(v: VehicleView, query: string): boolean {
  if (!query.trim()) return true;
  const plate = plateKey(query);
  const digits = query.replace(/\D/g, '').replace(/^0/, '');
  return (
    (plate !== '' && plateKey(v.plate).includes(plate)) ||
    searchKey(`${v.customer?.name ?? ''} ${v.make} ${v.model} ${v.vin}`).includes(searchKey(query)) ||
    (digits.length > 3 && (v.customer?.phone ?? '').replace(/\D/g, '').includes(digits))
  );
}

type Tab = 'open' | 'done' | 'unpaid';
export default function Jobs({ tab }: { tab?: string }) {
  const { db, t, f, job, go } = useApp();
  const [filter, setFilter] = useState<Tab>(tab === 'unpaid' ? 'unpaid' : 'open');
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  const list = db.orders
    .filter((o) =>
      searching
        ? matchesVehicle(o.vehicle, query)
        : filter === 'open'
          ? o.status !== 'delivered'
          : filter === 'done'
            ? o.status === 'delivered'
            : orderDue(o) > 0,
    )
    .sort(newestFirst);
  const rows = () => [
    [
      '#',
      t('job.date'),
      t('vehicle.plate'),
      t('vehicle.model'),
      t('vehicle.owner'),
      t('phone'),
      t('receipt.state'),
      t('job.items'),
      t('job.total'),
      t('job.paid'),
      t('job.due'),
    ],
    ...list.map((o) => [
      o.no,
      o.date,
      o.vehicle.plate,
      `${o.vehicle.make} ${o.vehicle.model}`,
      o.vehicle.customer?.name ?? '',
      o.vehicle.customer?.phone ?? '',
      t(`status.${o.status}`),
      o.items.map(job).join(', '),
      orderTotal(o),
      orderPaid(o),
      orderDue(o),
    ]),
  ];
  return (
    <>
      <PageHead title={t('nav.jobs')}>
        <ExportButton name="Torqbook jobs" rows={rows} />
        <button className="primary" onClick={() => go({ page: 'job' })}>
          <Icon name="plus" size={18} /> {t('newJob')}
        </button>
      </PageHead>
      <div className="filters">
        <Choice<Tab>
          label={t('nav.jobs')}
          value={searching ? null : filter}
          onChange={(v) => {
            setQuery('');
            setFilter(v);
          }}
          options={[
            ['open', t('jobs.open')],
            ['done', t('jobs.done')],
            ['unpaid', t('jobs.unpaid')],
          ]}
        />
        <SearchBox value={query} onChange={setQuery} placeholder={t('searchVehicle')} />
      </div>
      {list.length ? (
        <ul className="rows">
          {list.slice(0, LIMIT).map((o) => {
            const left = orderDue(o);
            return (
              <li key={o.id}>
                <button className="row" onClick={() => go({ page: 'job', id: o.id })}>
                  <Plate>{o.vehicle.plate}</Plate>
                  <span className="row-main">
                    <b>{o.vehicle.customer?.name || `${o.vehicle.make} ${o.vehicle.model}`}</b>
                    <small>
                      #{o.no}, {f.date(o.date)}
                      {o.items.length > 0 && `, ${o.items.map(job).join(', ')}`}
                    </small>
                  </span>
                  <Status value={o.status} />
                  <span className="amount">
                    <b>{f.money(orderTotal(o))}</b>
                    {left > 0 && (
                      <small className="late">
                        {t('job.due')} {f.money(left)}
                      </small>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>{searching ? t('noMatch') : t('jobs.empty')}</Empty>
      )}
      <ListCut total={list.length} />
    </>
  );
}

/** First step of a new job: which vehicle is standing in the yard? */
export function PickVehicle() {
  const { db, t, go, open } = useApp();
  const [query, setQuery] = useState('');
  const list = db.vehicles.filter((v) => (query.trim() ? matchesVehicle(v, query) : !v.archivedAt)).sort((a, b) => b.id - a.id);
  return (
    <>
      <PageHead title={t('newJob')} sub={t('jobs.which')} onBack={() => go({ page: 'jobs' })}>
        <button className="primary" onClick={() => open({ type: 'vehicle', onSaved: (id) => go({ page: 'job', vehicle: id }) })}>
          <Icon name="plus" size={18} /> {t('jobs.newVehicle')}
        </button>
      </PageHead>
      <div className="filters">
        <SearchBox value={query} onChange={setQuery} placeholder={t('searchVehicle')} />
      </div>
      {list.length ? (
        <ul className="rows">
          {list.slice(0, 40).map((v) => (
            <li key={v.id}>
              <button className="row" onClick={() => go({ page: 'job', vehicle: v.id })}>
                <Plate faded={v.archivedAt !== ''}>{v.plate}</Plate>
                <span className="row-main">
                  <b>
                    {v.make} {v.model}
                  </b>
                  <small>{v.customer?.name}</small>
                </span>
                {v.archivedAt && <span className="muted">{t('vehicles.archived')}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{query.trim() ? t('noMatch') : t('vehicles.empty')}</Empty>
      )}
    </>
  );
}
