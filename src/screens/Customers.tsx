import { useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useApp } from '../app';
import { orderDue, orderTotal, searchKey } from '../core/format';
import { customerSummaries, newestFirst } from '../core/selectors';
import type { CustomerSummary } from '../core/selectors';
import type { Customer, VehicleView } from '../core/types';
import { LevelBar } from '../ui/Bars';
import { Icon } from '../ui/icons';
import { Choice, Empty, ExportButton, Field, LIMIT, ListCut, Modal, PageHead, Plate, SearchBox, Status } from '../ui/kit';
import { matchesVehicle } from './Jobs';

function matches(c: CustomerSummary, query: string): boolean {
  const digits = query.replace(/\D/g, '').replace(/^0/, '');
  return (
    searchKey(c.name).includes(searchKey(query)) ||
    (digits.length > 2 && c.phone.replace(/\D/g, '').includes(digits)) ||
    c.vehicles.some((v) => matchesVehicle({ ...v, customer: null }, query))
  );
}

type Tab = 'active' | 'past';
export default function Customers() {
  const { db, t, f, go, open } = useApp();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('active');
  const all = useMemo(() => customerSummaries(db), [db]);
  const active = all.filter((c) => c.active).length;
  const searching = query.trim() !== '';
  const list = all.filter((c) => (searching ? matches(c, query) : c.active === (tab === 'active')));
  const rows = () => [
    [t('customer.name'), t('phone'), t('email'), t('nav.vehicles'), t('customer.billed'), t('job.due')],
    ...all.map((c) => [
      c.name,
      c.phone,
      c.email,
      c.vehicles.map((v) => `${v.plate} ${v.make} ${v.model}`.trim()).join(', '),
      c.billed,
      c.due,
    ]),
  ];
  return (
    <>
      <PageHead title={t('nav.customers')}>
        <ExportButton name="Torqbook customers" rows={rows} />
        <button className="primary" onClick={() => open({ type: 'customer', onSaved: (id) => go({ page: 'customer', id }) })}>
          <Icon name="plus" size={18} /> {t('customers.add')}
        </button>
      </PageHead>
      <div className="filters">
        <Choice<Tab>
          label={t('nav.customers')}
          value={searching ? null : tab}
          onChange={(v) => {
            setQuery('');
            setTab(v);
          }}
          options={[
            ['active', `${t('customers.active')} ${active}`],
            ['past', `${t('customers.past')} ${all.length - active}`],
          ]}
        />
        <SearchBox value={query} onChange={setQuery} placeholder={t('searchVehicle')} />
      </div>
      {list.length ? (
        <ul className="rows">
          {list.slice(0, LIMIT).map((c) => (
            <li key={c.id}>
              <button className="row" onClick={() => go({ page: 'customer', id: c.id })}>
                <span className="row-main">
                  <b>{c.name || t('unnamed')}</b>
                  <small>{[c.phone || t('noPhone'), c.last && f.date(c.last)].filter(Boolean).join(', ')}</small>
                </span>
                <span className="plates">
                  {c.vehicles.slice(0, 3).map((v) => (
                    <Plate key={v.id} faded={v.archivedAt !== ''}>
                      {v.plate || v.model}
                    </Plate>
                  ))}
                  {c.vehicles.length > 3 && <small>+{c.vehicles.length - 3}</small>}
                </span>
                <span className="amount">
                  <b>{f.money(c.billed)}</b>
                  {c.due > 0 && (
                    <small className="late">
                      {t('job.due')} {f.money(c.due)}
                    </small>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{searching ? t('noMatch') : t('customers.empty')}</Empty>
      )}
      <ListCut total={list.length} />
    </>
  );
}

export function CustomerDetail({ id }: { id: number }) {
  const { db, t, f, job, go, open, run, ask } = useApp();
  const c = useMemo(() => customerSummaries(db).find((x) => x.id === id), [db, id]);
  if (!c) return <Customers />;
  const orders = db.orders.filter((o) => o.customerId === id).sort(newestFirst);
  const remove = async () => {
    if (
      (await ask({
        title: t('customer.deleteTitle'),
        text: t('customer.deleteText', { name: c.name || c.phone }),
        confirm: t('delete'),
      })) &&
      (await run('deleteCustomer', { id }))
    )
      go({ page: 'customers' });
  };
  const vehicleRow = (v: VehicleView) => (
    <li key={v.id}>
      <button className="row" onClick={() => go({ page: 'vehicle', id: v.id })}>
        <Plate faded={v.archivedAt !== ''}>{v.plate}</Plate>
        <span className="row-main">
          <b>
            {v.make} {v.model} {v.year}
          </b>
        </span>
        {v.archivedAt && <span className="muted">{t('vehicles.archived')}</span>}
      </button>
    </li>
  );
  return (
    <>
      <PageHead
        onBack={() => go({ page: 'customers' })}
        title={c.name || t('unnamed')}
        sub={[c.phone || t('noPhone'), c.email].filter(Boolean).join(', ')}
      >
        {!c.vehicles.length && !c.orderCount && <button onClick={remove}>{t('delete')}</button>}
        <button onClick={() => open({ type: 'customer', customer: c })}>{t('edit')}</button>
        <button
          className="primary"
          onClick={() => open({ type: 'vehicle', customerId: id, onSaved: (v) => go({ page: 'vehicle', id: v }) })}
        >
          <Icon name="plus" size={18} /> {t('vehicles.add')}
        </button>
      </PageHead>
      <dl className="summary">
        <div>
          <dt>{t('nav.vehicles')}</dt>
          <dd>{c.vehicles.length}</dd>
        </div>
        <div>
          <dt>{t('nav.jobs')}</dt>
          <dd>{c.orderCount}</dd>
        </div>
        <div>
          <dt>{t('customer.billed')}</dt>
          <dd>{f.money(c.billed)}</dd>
          {c.billed > 0 && <LevelBar percent={(1 - c.due / c.billed) * 100} tone={c.due > 0 ? 'plain' : 'good'} label={t('job.paid')} />}
        </div>
        <div>
          <dt>{t('job.due')}</dt>
          <dd className={c.due > 0 ? 'late' : undefined}>{f.money(c.due)}</dd>
        </div>
      </dl>
      {c.note && <p className="note-box">{c.note}</p>}
      <section className="block">
        <h2>{t('nav.vehicles')}</h2>
        {c.vehicles.length ? (
          <ul className="rows">{[...c.vehicles].sort((a, b) => a.archivedAt.localeCompare(b.archivedAt)).map(vehicleRow)}</ul>
        ) : (
          <Empty>{t('vehicles.empty')}</Empty>
        )}
      </section>
      <section className="block">
        <h2>{t('nav.jobs')}</h2>
        {orders.length ? (
          <ul className="rows">
            {orders.map((o) => (
              <li key={o.id}>
                <button className="row" onClick={() => go({ page: 'job', id: o.id })}>
                  <Plate>{o.vehicle.plate}</Plate>
                  <span className="row-main">
                    <b>{o.items.map(job).join(', ') || o.complaint || t('job.noItems')}</b>
                    <small>{f.date(o.date)}</small>
                  </span>
                  <Status value={o.status} />
                  <span className="amount">
                    <b>{f.money(orderTotal(o))}</b>
                    {orderDue(o) > 0 && (
                      <small className="late">
                        {t('job.due')} {f.money(orderDue(o))}
                      </small>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t('jobs.empty')}</Empty>
        )}
      </section>
    </>
  );
}

export function CustomerForm({ customer, onSaved, onClose }: { customer?: Customer; onSaved?: (id: number) => void; onClose: () => void }) {
  const { t, run } = useApp();
  const [form, setForm] = useState({
    name: customer?.name ?? '',
    phone: customer?.phone ?? '',
    email: customer?.email ?? '',
    note: customer?.note ?? '',
  });
  const bind = (key: keyof typeof form) => ({
    id: `c-${key}`,
    value: form[key],
    autoComplete: 'off',
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value }),
  });
  return (
    <Modal title={t(customer ? 'customers.edit' : 'customers.add')} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await run('saveCustomer', { ...form, id: customer?.id });
          if (r) {
            onClose();
            onSaved?.(r.result);
          }
        }}
      >
        <Field label={t('customer.name')}>
          <input {...bind('name')} autoFocus />
        </Field>
        <Field label={t('phone')}>
          <input {...bind('phone')} inputMode="tel" />
        </Field>
        <Field label={t('email')}>
          <input {...bind('email')} type="email" />
        </Field>
        <Field label={t('note')}>
          <textarea {...bind('note')} rows={2} />
        </Field>
        <div className="modal-foot">
          <button type="button" onClick={onClose}>
            {t('cancel')}
          </button>
          <button className="primary">{t('save')}</button>
        </div>
      </form>
    </Modal>
  );
}
