import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { useApp } from '../app';
import { daysUntil, parseInteger, parseMoney, round, searchKey } from '../core/format';
import { isLow, reorderQty, stockLevel } from '../core/selectors';
import type { Part } from '../core/types';
import { LevelBar } from '../ui/Bars';
import { Icon } from '../ui/icons';
import { Choice, Empty, ExportButton, Field, LIMIT, ListCut, Modal, PageHead, SearchBox } from '../ui/kit';

const tone = (p: Part) => (p.stock === 0 ? 'bad' : isLow(p) ? 'warn' : 'good');

type Tab = 'all' | 'reorder';
export default function Parts({ tab }: { tab?: string }) {
  const { db, t, f, open, attempt, toast } = useApp();
  const [filter, setFilter] = useState<Tab>(tab === 'reorder' ? 'reorder' : 'all');
  const [query, setQuery] = useState('');
  const [receiving, setReceiving] = useState<Part | null>(null);
  const low = db.parts.filter(isLow);
  const key = searchKey(query);
  const list = db.parts
    .filter((p) => (key ? searchKey(`${p.name} ${p.sku} ${p.location} ${p.supplier}`).includes(key) : filter === 'all' || isLow(p)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const used = -db.movements
    .filter((m) => (m.reason === 'used' || m.reason === 'returned') && daysUntil(m.date) >= -30)
    .reduce((s, m) => s + m.change, 0);
  const rows = () => [
    [
      t('part.name'),
      t('part.sku'),
      t('part.supplier'),
      t('part.location'),
      t('part.stock'),
      t('part.minimum'),
      t('part.cost'),
      t('part.price'),
    ],
    ...list.map((p) => [p.name, p.sku, p.supplier, p.location, p.stock, p.minimum, p.cost, p.price]),
  ];
  const orderList = low
    .map((p) => `${reorderQty(p)} × ${p.name}${p.sku ? ` (${p.sku})` : ''}${p.supplier ? `, ${p.supplier}` : ''}`)
    .join('\n');
  return (
    <>
      <PageHead title={t('nav.parts')}>
        <ExportButton name="Torqbook parts" rows={rows} />
        <button className="primary" onClick={() => open({ type: 'part' })}>
          <Icon name="plus" size={18} /> {t('parts.add')}
        </button>
      </PageHead>
      {db.parts.length > 0 && (
        <dl className="summary">
          <div>
            <dt>{t('parts.value')}</dt>
            <dd>{f.money(round(db.parts.reduce((s, p) => s + p.stock * p.cost, 0)))}</dd>
            <small>{t('parts.valueHint')}</small>
          </div>
          <div>
            <dt>{t('parts.kinds')}</dt>
            <dd>{db.parts.length}</dd>
          </div>
          <div>
            <dt>{t('parts.low')}</dt>
            <dd className={low.length ? 'late' : undefined}>{low.length}</dd>
          </div>
          <div>
            <dt>{t('parts.used30')}</dt>
            <dd>{Math.max(0, used)}</dd>
          </div>
        </dl>
      )}
      <div className="filters">
        <Choice<Tab>
          label={t('nav.parts')}
          value={key ? null : filter}
          onChange={(v) => {
            setQuery('');
            setFilter(v);
          }}
          options={[
            ['all', `${t('all')} ${db.parts.length}`],
            ['reorder', `${t('parts.reorder')} ${low.length}`],
          ]}
        />
        <SearchBox value={query} onChange={setQuery} placeholder={t('parts.search')} />
        {filter === 'reorder' && !key && low.length > 0 && (
          <button
            onClick={() =>
              attempt(async () => {
                await navigator.clipboard.writeText(orderList);
                toast(t('part.copied'));
              })
            }
          >
            <Icon name="copy" size={18} /> {t('part.copyList')}
          </button>
        )}
      </div>
      {list.length ? (
        <ul className="rows parts">
          {list.slice(0, LIMIT).map((p) => (
            <li key={p.id}>
              <button className="row" onClick={() => open({ type: 'part', part: p })}>
                {p.location && <span className="shelf">{p.location}</span>}
                <span className="row-main">
                  <b>{p.name}</b>
                  <small>{[p.sku, p.supplier].filter(Boolean).join(', ')}</small>
                </span>
                <span className="stock">
                  <span>
                    <b>{p.stock}</b> {isLow(p) && <small className="late">{t('part.order', { n: reorderQty(p) })}</small>}
                  </span>
                  <LevelBar percent={stockLevel(p)} tone={tone(p)} mark={p.minimum ? 100 / 3 : undefined} label={`${p.name}: ${p.stock}`} />
                </span>
                <span className="amount">
                  <b>{f.money(p.price)}</b>
                </span>
              </button>
              <button onClick={() => setReceiving(p)}>{t('part.receive')}</button>
            </li>
          ))}
        </ul>
      ) : key ? (
        <Empty>{t('noMatch')}</Empty>
      ) : filter === 'reorder' && db.parts.length ? (
        <Empty>{t('parts.allFull')}</Empty>
      ) : (
        <Empty>
          <b>{t('parts.empty')}</b> {t('parts.emptyHint')}
        </Empty>
      )}
      <ListCut total={list.length} />
      {receiving && <ReceiveDialog part={receiving} onClose={() => setReceiving(null)} />}
    </>
  );
}

function ReceiveDialog({ part, onClose }: { part: Part; onClose: () => void }) {
  const { t, run } = useApp();
  const [value, setValue] = useState(String(reorderQty(part)));
  return (
    <Modal title={part.name} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run('moveStock', { id: part.id, change: parseInteger(value) ?? 0, reason: 'purchase' })) onClose();
        }}
      >
        <Field label={t('part.receiveText')}>
          <input id="receive" type="number" min={1} value={value} onChange={(e) => setValue(e.target.value)} autoFocus required />
        </Field>
        <div className="modal-foot">
          <button type="button" onClick={onClose}>
            {t('cancel')}
          </button>
          <button className="primary">{t('part.receive')}</button>
        </div>
      </form>
    </Modal>
  );
}

const show = (n: number | undefined) => (n ? String(n) : '');
export function PartForm({ part, onClose }: { part?: Part; onClose: () => void }) {
  const { db, t, f, run, ask, go } = useApp();
  const [form, setForm] = useState({
    name: part?.name ?? '',
    sku: part?.sku ?? '',
    supplier: part?.supplier ?? '',
    location: part?.location ?? '',
    stock: String(part?.stock ?? 0),
    minimum: String(part?.minimum ?? 1),
    cost: show(part?.cost),
    price: show(part?.price),
    note: part?.note ?? '',
  });
  const field = (key: keyof typeof form, label: string, more: object = {}) => (
    <Field label={label}>
      <input
        id={`p-${key}`}
        value={form[key]}
        autoComplete="off"
        onChange={(e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value })}
        {...more}
      />
    </Field>
  );
  const cost = parseMoney(form.cost);
  const price = parseMoney(form.price);
  const moves = part
    ? db.movements
        .filter((m) => m.partId === part.id)
        .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
        .slice(0, 8)
    : [];
  const remove = async () => {
    if (
      part &&
      (await ask({ title: t('part.deleteTitle'), text: t('part.deleteText', { name: part.name }), confirm: t('delete') })) &&
      (await run('deletePart', { id: part.id }))
    )
      onClose();
  };
  return (
    <Modal wide title={t(part ? 'parts.edit' : 'parts.add')} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run('savePart', { ...form, id: part?.id })) onClose();
        }}
      >
        <div className="grid three">
          {field('name', t('part.name'), { autoFocus: true, required: true })}
          {field('sku', t('part.sku'))}
          {field('supplier', t('part.supplier'))}
          {field('stock', t('part.stock'), { type: 'number', min: 0 })}
          {field('minimum', t('part.minimum'), { type: 'number', min: 0 })}
          {field('location', t('part.location'))}
          {field('cost', t('part.cost'), { inputMode: 'decimal' })}
          {field('price', t('part.price'), { inputMode: 'decimal' })}
          <div className="field">
            <span>{t('part.margin')}</span>
            <output className="margin">
              {price > 0 && cost >= 0 ? `${f.money(price - cost)} (${Math.round(((price - cost) / price) * 100)}%)` : '–'}
            </output>
          </div>
        </div>
        {moves.length > 0 && (
          <section className="moves">
            <h3>{t('part.movements')}</h3>
            <ul>
              {moves.map((m) => {
                const order = db.orders.find((o) => o.id === m.orderId);
                return (
                  <li key={m.id}>
                    <span>{f.date(m.date)}</span>
                    <span>{t(`reason.${m.reason}`)}</span>
                    {order ? (
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          onClose();
                          go({ page: 'job', id: order.id });
                        }}
                      >
                        {t('job.no', { n: order.no })}
                      </button>
                    ) : (
                      <span />
                    )}
                    <b>{m.change > 0 ? `+${m.change}` : m.change}</b>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div className="modal-foot">
          {part && (
            <button type="button" className="left" onClick={remove}>
              {t('delete')}
            </button>
          )}
          <button type="button" onClick={onClose}>
            {t('cancel')}
          </button>
          <button className="primary">{t('save')}</button>
        </div>
      </form>
    </Modal>
  );
}
