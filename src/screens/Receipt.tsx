import { createPortal } from 'react-dom';
import { useApp } from '../app';
import { orderDue, orderPaid, orderTotal } from '../core/format';
import type { OrderView } from '../core/types';
import { Modal } from '../ui/kit';

function Sheet({ order: o }: { order: OrderView }) {
  const { db, t, f, job, zone } = useApp();
  const s = db.settings;
  const v = o.vehicle;
  const line = (label: string, value: number, strong?: boolean) => (
    <div className={strong ? 'strong' : undefined}>
      <dt>{label}</dt>
      <dd>{f.money(value)}</dd>
    </div>
  );
  return (
    <article className="receipt">
      <header>
        {s.logo && <img src={s.logo} alt="" />}
        <div>
          <h3>{s.name}</h3>
          <p>{[s.contact, s.phone, s.email].filter(Boolean).join(', ')}</p>
          <p>{s.address}</p>
          {s.taxId && (
            <p>
              {t('settings.tax')}: {s.taxId}
            </p>
          )}
        </div>
        <div className="receipt-no">
          <b>{t('receipt.title', { n: o.no })}</b>
          <p>{f.date(o.date)}</p>
        </div>
      </header>
      <div className="receipt-facts">
        <p>
          <b>{v.customer?.name}</b>
          <br />
          {v.customer?.phone}
        </p>
        <p>
          <b>{v.plate}</b>
          <br />
          {v.make} {v.model} {v.year}
        </p>
        <p>
          {o.odometer !== null && f.distance(o.odometer)}
          {v.vin && (
            <>
              <br />
              {t('vehicle.vin')} {v.vin}
            </>
          )}
        </p>
      </div>
      {o.complaint && (
        <p>
          <b>{t('job.complaint')}:</b> {o.complaint}
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>{t('receipt.work')}</th>
            <th>{t('receipt.state')}</th>
            <th>{t('job.parts')}</th>
            <th>{t('job.labour')}</th>
          </tr>
        </thead>
        <tbody>
          {o.items.map((i, n) => (
            <tr key={n}>
              <td>
                {job(i)}
                <small>
                  {[i.job !== 'panel' && zone(i.zone), i.partName && `${i.partQty} × ${i.partName}`, i.note].filter(Boolean).join(', ')}
                </small>
              </td>
              <td>{t(`action.${i.action}`)}</td>
              <td>{i.parts ? f.money(i.parts) : ''}</td>
              <td>{i.labour ? f.money(i.labour) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl>
        {o.discount > 0 && line(t('job.discount'), -o.discount)}
        {line(t('job.total'), orderTotal(o), true)}
        {orderPaid(o) > 0 && line(t('job.paid'), orderPaid(o))}
        {orderDue(o) > 0 && line(t('job.due'), orderDue(o))}
      </dl>
      {o.nextDate && (
        <p>
          <b>{t('job.next')}:</b> {f.date(o.nextDate)}
          {o.nextOdometer !== null && ` / ${f.distance(o.nextOdometer)}`}
        </p>
      )}
      {s.receiptNote && <p>{s.receiptNote}</p>}
      <div className="signatures">
        <span>{t('receipt.given')}</span>
        <span>{t('receipt.received')}</span>
      </div>
      <p className="legal">{t('receipt.legal')}</p>
    </article>
  );
}

export default function Receipt({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  const { db, t } = useApp();
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) return null;
  return (
    <>
      <Modal wide title={t('job.receipt')} onClose={onClose}>
        <div className="receipt-frame">
          <Sheet order={order} />
        </div>
        <div className="modal-foot">
          <button className="primary" onClick={() => window.print()}>
            {t('receipt.print')}
          </button>
        </div>
      </Modal>
      {createPortal(
        <div className="print-only">
          <Sheet order={order} />
        </div>,
        document.body,
      )}
    </>
  );
}
