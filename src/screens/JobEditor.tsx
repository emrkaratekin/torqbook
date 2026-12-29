import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useApp } from '../app';
import { addMonths, orderPaid, parseMoney, round, searchKey, today } from '../core/format';
import { ACTIONS, METHODS, STATUSES } from '../core/rules';
import { clockSeconds, newestFirst, priceHint, visits } from '../core/selectors';
import type { OrderStatus, OrderView, PaymentMethod, VehicleView, WorkAction } from '../core/types';
import { ACTION_COLOR, heavier, ZONES } from '../core/zones';
import type { Layer } from '../core/zones';
import { storage } from '../storage';
import { LevelBar } from '../ui/Bars';
import { Stopwatch } from '../ui/Gauge';
import { Icon } from '../ui/icons';
import { Choice, Empty, Field, Modal, PageHead, Photo, SearchBox, shrinkPhoto } from '../ui/kit';
import { suggestTemplate } from './MessageDialog';
import { VisitRow } from './Vehicles';

const Stage = lazy(() => import('../three/Stage'));
const amount = (v: string): number => parseMoney(v) || 0;
const show = (n: number): string => (n ? String(n) : '');

interface DraftItem {
  key: number;
  zone: string;
  job: string;
  name: string;
  action: WorkAction;
  note: string;
  partId: number | null;
  partQty: number;
  partName: string;
  parts: string;
  labour: string;
  photo: string;
}
interface Draft {
  date: string;
  odometer: string;
  complaint: string;
  note: string;
  status: OrderStatus;
  nextDate: string;
  nextOdometer: string;
  discount: string;
  items: DraftItem[];
}
const toDraft = (o?: OrderView): Draft => ({
  date: o?.date ?? today(),
  odometer: o?.odometer?.toString() ?? '',
  complaint: o?.complaint ?? '',
  note: o?.note ?? '',
  status: o?.status ?? 'waiting',
  nextDate: o?.nextDate ?? '',
  nextOdometer: o?.nextOdometer?.toString() ?? '',
  discount: show(o?.discount ?? 0),
  items: (o?.items ?? []).map((i, n) => ({ ...i, key: n + 1, parts: show(i.parts), labour: show(i.labour) })),
});

function JobClock({ order, onUse }: { order?: OrderView; onUse: (money: number) => void }) {
  const { db, t, f, run } = useApp();
  const [now, setNow] = useState(Date.now());
  const running = Boolean(order?.clockStarted);
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const seconds = order ? clockSeconds(order, now) : 0;
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
  const rate = db.settings.hourlyRate;
  const value = Math.round((seconds / 3600) * rate);
  return (
    <section className="panel clock">
      <Stopwatch seconds={seconds} running={running} />
      <div>
        <h2>{t('clock.title')}</h2>
        <strong className="clock-time">
          {two(seconds / 3600)}:{two((seconds / 60) % 60)}:{two(seconds % 60)}
        </strong>
        {order ? (
          <>
            <div className="actions">
              <button className={running ? '' : 'primary'} onClick={() => run('toggleClock', { id: order.id })}>
                {t(running ? 'clock.stop' : 'clock.start')}
              </button>
              {seconds > 0 && !running && <button onClick={() => run('resetClock', { id: order.id })}>{t('clock.reset')}</button>}
            </div>
            {rate > 0 ? (
              value > 0 && (
                <button className="chip" onClick={() => onUse(value)}>
                  {t('clock.use', { v: f.money(value) })}
                </button>
              )
            ) : (
              <p className="muted">{t('clock.noRate')}</p>
            )}
          </>
        ) : (
          <p className="muted">{t('clock.saveFirst')}</p>
        )}
      </div>
    </section>
  );
}

function PaymentDialog({ orderId, due, onClose }: { orderId: number; due: number; onClose: () => void }) {
  const { t, f, run, toast } = useApp();
  const [value, setValue] = useState(show(due));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  return (
    <Modal title={t('job.takePayment')} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run('addPayment', { id: orderId, amount: value, method })) {
            toast(t('job.paymentSaved'));
            onClose();
          }
        }}
      >
        <p className="muted">
          {t('job.due')}: {f.money(due)}
        </p>
        <Field label={t('job.amount')}>
          <input id="payment-amount" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} autoFocus required />
        </Field>
        <Choice
          label={t('job.payments')}
          value={method}
          onChange={setMethod}
          options={METHODS.map((m) => [m, t(`method.${m}`)] as const)}
        />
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

export default function JobEditor({ order, vehicle }: { order?: OrderView; vehicle: VehicleView }) {
  const app = useApp();
  const { db, t, f, zone: zoneName, job, run, attempt, go, open, ask, toast, dirty } = app;
  const zones = ZONES[vehicle.kind];
  const [draft, setDraft] = useState(() => toDraft(order));
  const [zone, setZone] = useState<string | null>(null);
  const [layer, setLayer] = useState<Layer>('mechanical');
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState('');
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);

  // The clock can move a waiting job to "in progress" while the form is open.
  const savedStatus = order?.status;
  useEffect(() => {
    if (savedStatus) setDraft((d) => ({ ...d, status: savedStatus }));
  }, [savedStatus]);

  const change = (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => {
    dirty.current = true;
    setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  };
  const bind = (key: 'date' | 'odometer' | 'complaint' | 'note' | 'nextDate' | 'nextOdometer' | 'discount') => ({
    value: draft[key],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change({ [key]: e.target.value }),
  });
  const pick = (id: string | null) => {
    setZone(id);
    setQuery('');
    if (id) setLayer(zones[id].layer);
  };
  /** Pressing the same mark again removes the job. Another mark keeps the price and the note. */
  const mark = (zoneId: string, jobId: string, name: string, action: WorkAction) =>
    change((d) => {
      const hit = d.items.find((i) => i.zone === zoneId && i.job === jobId && i.name === name);
      if (hit?.action === action) return { items: d.items.filter((i) => i !== hit) };
      if (hit) return { items: d.items.map((i) => (i === hit ? { ...i, action } : i)) };
      const key = Math.max(0, ...d.items.map((i) => i.key)) + 1;
      return {
        items: [
          ...d.items,
          {
            key,
            zone: zoneId,
            job: jobId,
            name,
            action,
            note: '',
            partId: null,
            partQty: 0,
            partName: '',
            parts: '',
            labour: '',
            photo: '',
          },
        ],
      };
    });
  const update = (key: number, patch: Partial<DraftItem>) =>
    change((d) => ({ items: d.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));

  const colors = useMemo(() => {
    const worst: Record<string, WorkAction> = {};
    for (const i of draft.items) worst[i.zone] = heavier(worst[i.zone], i.action);
    return Object.fromEntries(Object.entries(worst).map(([k, a]) => [k, ACTION_COLOR[a]]));
  }, [draft.items]);

  const total = round(Math.max(0, draft.items.reduce((s, i) => s + amount(i.parts) + amount(i.labour), 0) - amount(draft.discount)));
  const paid = order ? orderPaid(order) : 0;
  const due = round(total - paid);
  const visitNo = visits(db, vehicle.id);
  const earlier = db.orders
    .filter((o) => o.vehicleId === vehicle.id && o.id !== order?.id && (!order || newestFirst(order, o) < 0))
    .sort(newestFirst);
  const alreadyOpen = order ? undefined : earlier.find((o) => o.status !== 'delivered');

  const save = async (): Promise<number | null> => {
    if (busy) return null;
    setBusy(true);
    const r = await run('saveOrder', { ...draft, id: order?.id, vehicleId: vehicle.id });
    setBusy(false);
    if (!r) return null;
    dirty.current = false;
    toast(t('job.saved'));
    if (!order) go({ page: 'job', id: r.result }, true);
    return r.result;
  };
  /** Payments, receipts and messages always work with what is saved. */
  const saved = async (then: () => void) => {
    if (!dirty.current || (await save())) then();
  };
  const remove = async () => {
    if (!order || !(await ask({ title: t('job.deleteTitle'), text: t('job.deleteText', { n: order.no }), confirm: t('delete') }))) return;
    if (await run('deleteOrder', { id: order.id })) {
      dirty.current = false;
      go({ page: 'vehicle', id: vehicle.id });
    }
  };
  const addPhoto = (key: number, file?: File) =>
    file && attempt(async () => update(key, { photo: await storage.savePhoto(await shrinkPhoto(file)) }));
  const useClock = (money: number) => {
    const free = draft.items.find((i) => !amount(i.labour)) ?? draft.items[0];
    if (free) update(free.key, { labour: String(money) });
    else toast(t('clock.needItem'));
  };

  const found = query.trim()
    ? Object.entries(zones)
        .flatMap(([z, { jobs }]) => jobs.map((id) => ({ zone: z, job: id, name: '' })))
        .filter((i) => searchKey(`${job(i)} ${zoneName(i.zone)}`).includes(searchKey(query)))
        .slice(0, 12)
    : [];
  const jobLine = (zoneId: string, jobId: string, name = '') => {
    const active = draft.items.find((i) => i.zone === zoneId && i.job === jobId && i.name === name);
    return (
      <li key={`${zoneId}-${jobId}-${name}`} className="job-line">
        <span>
          {job({ zone: zoneId, job: jobId, name })}
          {query.trim() && jobId !== 'panel' && <small>{zoneName(zoneId)}</small>}
        </span>
        <span className="marks">
          {ACTIONS.filter((a) => a !== 'painted' || zones[zoneId].layer === 'body').map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={active?.action === a}
              style={{ '--mark': ACTION_COLOR[a] }}
              onClick={() => mark(zoneId, jobId, name, a)}
            >
              {t(`action.${a}`)}
            </button>
          ))}
        </span>
      </li>
    );
  };
  const reserved = (partId: number) => order?.items.filter((i) => i.partId === partId).reduce((s, i) => s + i.partQty, 0) ?? 0;

  return (
    <>
      <PageHead
        onBack={() => go({ page: 'vehicle', id: vehicle.id })}
        title={order ? t('job.no', { n: order.no }) : t('newJob')}
        sub={[
          t('visit', { n: order ? (visitNo.get(order.id) ?? 1) : visitNo.size + 1 }),
          vehicle.plate,
          `${vehicle.make} ${vehicle.model}`.trim(),
          vehicle.customer?.name,
        ]
          .filter(Boolean)
          .join(', ')}
      >
        {order && (
          <>
            <button className="icon-button" onClick={remove} aria-label={t('delete')}>
              <Icon name="trash" />
            </button>
            <button onClick={() => saved(() => open({ type: 'receipt', orderId: order.id }))}>
              <Icon name="receipt" size={18} /> {t('job.receipt')}
            </button>
            <button
              onClick={() =>
                saved(() =>
                  open({ type: 'message', vehicle, orderId: order.id, template: suggestTemplate({ ...order, status: draft.status }) }),
                )
              }
            >
              <Icon name="message" size={18} /> {t('job.message')}
            </button>
          </>
        )}
      </PageHead>
      {alreadyOpen && (
        <div className="notice">
          <span>{t('job.openWarning', { no: t('job.no', { n: alreadyOpen.no }) })}</span>
          <button onClick={() => go({ page: 'job', id: alreadyOpen.id })}>{t('job.goOpen')}</button>
        </div>
      )}
      <Choice
        label={t('receipt.state')}
        value={draft.status}
        onChange={(status) => change({ status })}
        options={STATUSES.map((s) => [s, t(`status.${s}`)] as const)}
      />

      <div className="workbench">
        <div className="stage-box">
          <Suspense fallback={<div className="stage-note">{t('stage.loading')}</div>}>
            <Stage body={vehicle.body} layer={layer} selected={zone} colors={colors} onSelect={pick} />
          </Suspense>
          <div className="stage-tools">
            <Choice<Layer>
              label={t('vehicle.body')}
              value={layer}
              onChange={(l) => {
                setLayer(l);
                setZone(null);
              }}
              options={[
                ['mechanical', t('view.mechanical')],
                ['body', t('view.body')],
              ]}
            />
          </div>
          <select
            id="zone"
            className="zone-select"
            aria-label={t('job.pickZone')}
            value={zone ?? ''}
            onChange={(e) => pick(e.target.value || null)}
          >
            <option value="">{t('job.pickZone')}</option>
            {(['mechanical', 'body'] as const).map((l) => (
              <optgroup key={l} label={t(`view.${l}`)}>
                {Object.entries(zones)
                  .filter(([, z]) => z.layer === l)
                  .map(([id]) => (
                    <option key={id} value={id}>
                      {zoneName(id)}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="side">
          <SearchBox id="job-search" value={query} onChange={setQuery} placeholder={t('job.search')} />
          {query.trim() ? (
            <ul className="job-lines">
              {found.map((i) => jobLine(i.zone, i.job))}
              {!found.length && <li className="muted">{t('noMatch')}</li>}
            </ul>
          ) : zone ? (
            <section>
              <div className="panel-head">
                <h2>{zoneName(zone)}</h2>
                <button className="link" onClick={() => setZone(null)}>
                  {t('close')}
                </button>
              </div>
              <ul className="job-lines">
                {zones[zone].jobs.map((id) => jobLine(zone, id))}
                {draft.items.filter((i) => i.zone === zone && !i.job).map((i) => jobLine(zone, '', i.name))}
              </ul>
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = custom.trim();
                  if (name && !draft.items.some((i) => i.zone === zone && i.name === name)) mark(zone, '', name, 'replaced');
                  setCustom('');
                }}
              >
                <input
                  id="custom-job"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  placeholder={t('job.custom')}
                  aria-label={t('job.custom')}
                />
                <button>{t('add')}</button>
              </form>
            </section>
          ) : (
            <>
              <div className="hint">
                <b>{t('job.tapPart')}</b>
                <p>{t('job.tapHint')}</p>
              </div>
              <JobClock order={order} onUse={useClock} />
            </>
          )}
        </div>
      </div>

      <section className="block">
        <h2>{t('job.items')}</h2>
        {draft.items.length ? (
          <ul className="items">
            {draft.items.map((i) => {
              const hint = priceHint(db, vehicle.kind, i.zone, i, order?.id);
              const unused = hint && !amount(i.parts) && !amount(i.labour);
              return (
                <li key={i.key}>
                  <button className="item-name" onClick={() => zones[i.zone] && pick(i.zone)}>
                    <i style={{ background: ACTION_COLOR[i.action] }} />
                    <span>
                      <b>{job(i)}</b>
                      <small>
                        {i.job !== 'panel' && `${zoneName(i.zone)}, `}
                        {t(`action.${i.action}`)}
                      </small>
                    </span>
                  </button>
                  <div className="item-stock">
                    <select
                      id={`stock-${i.key}`}
                      aria-label={t('job.fromStock')}
                      value={i.partId ?? ''}
                      onChange={(e) => {
                        const part = db.parts.find((p) => p.id === Number(e.target.value));
                        update(
                          i.key,
                          part
                            ? { partId: part.id, partName: part.name, partQty: 1, parts: show(part.price) }
                            : { partId: null, partName: '', partQty: 0 },
                        );
                      }}
                    >
                      <option value="">{t('job.notStock')}</option>
                      {i.partId && !db.parts.some((p) => p.id === i.partId) && <option value={i.partId}>{i.partName}</option>}
                      {db.parts.map((p) => (
                        <option key={p.id} value={p.id} disabled={p.stock + reserved(p.id) < 1}>
                          {p.name} ({t('job.left', { n: p.stock + reserved(p.id) })})
                        </option>
                      ))}
                    </select>
                    {i.partId && (
                      <input
                        id={`qty-${i.key}`}
                        type="number"
                        min={1}
                        value={i.partQty}
                        aria-label={t('job.qty')}
                        onChange={(e) => {
                          const partQty = Math.max(1, Math.floor(Number(e.target.value)) || 1);
                          const part = db.parts.find((p) => p.id === i.partId);
                          update(i.key, { partQty, ...(part ? { parts: show(round(part.price * partQty)) } : {}) });
                        }}
                      />
                    )}
                  </div>
                  <input
                    className="item-note"
                    id={`note-${i.key}`}
                    value={i.note}
                    onChange={(e) => update(i.key, { note: e.target.value })}
                    placeholder={t('job.itemNote')}
                    aria-label={`${job(i)}: ${t('note')}`}
                  />
                  <label className="price">
                    <span>{t('job.parts')}</span>
                    <input
                      id={`parts-${i.key}`}
                      inputMode="decimal"
                      value={i.parts}
                      onChange={(e) => update(i.key, { parts: e.target.value })}
                      aria-invalid={Number.isNaN(parseMoney(i.parts))}
                    />
                  </label>
                  <label className="price">
                    <span>{t('job.labour')}</span>
                    <input
                      id={`labour-${i.key}`}
                      inputMode="decimal"
                      value={i.labour}
                      onChange={(e) => update(i.key, { labour: e.target.value })}
                      aria-invalid={Number.isNaN(parseMoney(i.labour))}
                    />
                  </label>
                  <div className="item-tools">
                    {i.photo ? (
                      <span className="thumb">
                        <Photo id={i.photo} alt={job(i)} />
                        <button onClick={() => update(i.key, { photo: '' })} aria-label={t('remove')}>
                          <Icon name="close" size={14} />
                        </button>
                      </span>
                    ) : (
                      <label className="icon-button" title={t('job.photo')}>
                        <Icon name="photo" />
                        <input
                          id={`photo-${i.key}`}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => addPhoto(i.key, e.target.files?.[0])}
                          aria-label={`${job(i)}: ${t('job.photo')}`}
                        />
                      </label>
                    )}
                    <button
                      className="icon-button"
                      onClick={() => change((d) => ({ items: d.items.filter((x) => x.key !== i.key) }))}
                      aria-label={`${job(i)}: ${t('remove')}`}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                  {unused && (
                    <button
                      className="chip"
                      title={t('job.usualHint')}
                      onClick={() => update(i.key, { parts: show(hint.parts), labour: show(hint.labour) })}
                    >
                      {t('job.usual', { v: f.money(hint.parts + hint.labour) })}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>{t('job.noItems')}</Empty>
        )}
      </section>

      <section className="block">
        <h2>{t('job.details')}</h2>
        <div className="grid three">
          <Field label={t('job.date')}>
            <input id="job-date" type="date" required {...bind('date')} />
          </Field>
          <Field label={`${t('job.odometer')} (${db.settings.distance})`}>
            <input id="job-odometer" inputMode="numeric" {...bind('odometer')} />
          </Field>
          <Field label={t('job.discount')}>
            <input id="job-discount" inputMode="decimal" {...bind('discount')} />
          </Field>
          <Field label={t('job.complaint')} wide>
            <textarea id="job-complaint" rows={2} {...bind('complaint')} />
          </Field>
          <div className="field">
            <label htmlFor="job-next">{t('job.next')}</label>
            <input id="job-next" type="date" {...bind('nextDate')} />
            <span className="quick">
              {[3, 6, 12].map((m) => (
                <button key={m} type="button" onClick={() => change({ nextDate: addMonths(draft.date || today(), m) })}>
                  {t('job.months', { n: m })}
                </button>
              ))}
            </span>
          </div>
          <Field label={`${t('job.nextOdometer')} (${db.settings.distance})`}>
            <input id="job-next-odometer" inputMode="numeric" {...bind('nextOdometer')} />
          </Field>
          <Field label={t('job.privateNote')}>
            <textarea id="job-note" rows={2} {...bind('note')} />
          </Field>
        </div>
      </section>

      {earlier.length > 0 && (
        <section className="block">
          <h2>{t('job.earlier')}</h2>
          <ul className="rows">
            {earlier.slice(0, 5).map((o) => (
              <VisitRow key={o.id} order={o} no={visitNo.get(o.id) ?? 0} />
            ))}
          </ul>
        </section>
      )}

      {order && order.payments.length > 0 && (
        <section className="block">
          <h2>{t('job.payments')}</h2>
          <ul className="rows">
            {order.payments.map((p) => (
              <li key={p.id} className="payment">
                <span>{f.date(p.date)}</span>
                <span className="row-main">{t(`method.${p.method}`)}</span>
                <b>{f.money(p.amount)}</b>
                <button
                  className="icon-button"
                  aria-label={t('job.deletePayment')}
                  onClick={async () => {
                    if (
                      await ask({
                        title: t('job.deletePayment'),
                        text: t('job.deletePaymentText', { v: f.money(p.amount) }),
                        confirm: t('delete'),
                      })
                    )
                      void run('deletePayment', { id: order.id, paymentId: p.id });
                  }}
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="save-bar">
        <dl>
          <div>
            <dt>{t('job.total')}</dt>
            <dd>{f.money(total)}</dd>
          </div>
          {paid > 0 && (
            <div>
              <dt>{t('job.paid')}</dt>
              <dd>{f.money(paid)}</dd>
            </div>
          )}
          {order && total > 0 && (
            <div>
              <dt>{t('job.due')}</dt>
              <dd className={due > 0 ? 'late' : undefined}>{f.money(due)}</dd>
            </div>
          )}
        </dl>
        {total > 0 && (
          <LevelBar
            percent={(paid / total) * 100}
            tone={due > 0 ? 'plain' : 'good'}
            label={`${t('job.paid')} ${Math.round((paid / total) * 100)}%`}
          />
        )}
        {order && due > 0 && <button onClick={() => saved(() => setPaying(true))}>{t('job.takePayment')}</button>}
        <button className="primary big" onClick={save} disabled={busy}>
          {t('save')}
        </button>
      </div>
      {paying && order && <PaymentDialog orderId={order.id} due={due} onClose={() => setPaying(false)} />}
    </>
  );
}
