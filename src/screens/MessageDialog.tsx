import { useState } from 'react';
import { useApp } from '../app';
import { orderDue, orderTotal, round, today, whatsappNumber } from '../core/format';
import { fillTemplate, isTemplate } from '../core/message';
import { TEMPLATES } from '../core/rules';
import { newestFirst, reminders } from '../core/selectors';
import type { Order, TemplateId, VehicleView } from '../core/types';
import { Icon } from '../ui/icons';
import { Field, Modal } from '../ui/kit';

/** Which message fits the state the job is in. */
export function suggestTemplate(order?: Order): TemplateId | undefined {
  if (!order) return undefined;
  if (order.status === 'ready') return 'ready';
  if (order.status === 'delivered') return orderDue(order) > 0 ? 'balance' : 'service';
  return orderTotal(order) > 0 ? 'quote' : undefined;
}

export default function MessageDialog({
  vehicle,
  orderId,
  template,
  onClose,
}: {
  vehicle: VehicleView;
  orderId?: number;
  template?: TemplateId;
  onClose: () => void;
}) {
  const { db, t, f, run, go } = useApp();
  const mine = db.orders.filter((o) => o.vehicleId === vehicle.id && o.customerId === vehicle.customerId).sort(newestFirst);
  const order = db.orders.find((o) => o.id === orderId) ?? mine[0];
  const due = orderId ? orderDue(order) : round(mine.reduce((s, o) => s + orderDue(o), 0));
  const open = reminders(db).filter((r) => r.vehicle.id === vehicle.id);
  const reminderOf = (id: string) => open.find((r) => r.type === id);
  const usable: Record<TemplateId, boolean> = {
    ready: Boolean(order),
    quote: Boolean(order && orderTotal(order)),
    service: Boolean(reminderOf('service')),
    inspection: Boolean(reminderOf('inspection')),
    balance: due > 0,
  };
  const options = [
    ...TEMPLATES.filter((id) => usable[id]).map((id) => ({
      id: id as string,
      name: t(`template.${id}`),
      text: db.settings.templates[id] || t(`template.text.${id}`),
    })),
    ...db.settings.customTemplates,
    { id: 'blank', name: t('message.blank'), text: '' },
  ];
  const fill = (o: (typeof options)[number]) =>
    fillTemplate(o.text, {
      customer: vehicle.customer?.name ?? '',
      plate: vehicle.plate || `${vehicle.make} ${vehicle.model}`.trim(),
      vehicle: `${vehicle.make} ${vehicle.model}`.trim(),
      date: f.date(reminderOf(o.id)?.date ?? today()),
      total: order ? f.money(orderTotal(order)) : '',
      due: f.money(due),
      shop: db.settings.name,
    });
  const first = options.find((o) => o.id === template) ?? options[0];
  const [selected, setSelected] = useState(first.id);
  const [text, setText] = useState(() => fill(first));
  const [mark, setMark] = useState(true);
  const number = whatsappNumber(vehicle.customer?.phone ?? '', db.settings.dialCode);
  const reminder = isTemplate(selected) ? reminderOf(selected) : undefined;
  return (
    <Modal wide title={t('message.title')} onClose={onClose}>
      <p className="muted">{[vehicle.customer?.name, vehicle.customer?.phone, vehicle.plate].filter(Boolean).join(', ')}</p>
      <div className="message">
        <fieldset>
          <legend>{t('message.which')}</legend>
          {options.map((o) => (
            <label key={o.id} className="radio">
              <input
                type="radio"
                name="template"
                id={`m-${o.id}`}
                checked={selected === o.id}
                onChange={() => {
                  setSelected(o.id);
                  setText(fill(o));
                }}
              />
              {o.name}
            </label>
          ))}
        </fieldset>
        <div>
          <Field label={t('message.text')}>
            <textarea id="m-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          {reminder && !reminder.notified && (
            <label className="check">
              <input id="m-mark" type="checkbox" checked={mark} onChange={(e) => setMark(e.target.checked)} /> {t('message.mark')}
            </label>
          )}
          <p className={number ? 'muted' : 'late'}>{t(number ? 'message.hint' : 'message.noNumber')}</p>
        </div>
      </div>
      <div className="modal-foot">
        <button
          type="button"
          className="link left"
          onClick={() => {
            onClose();
            go({ page: 'settings', tab: 'templates' });
          }}
        >
          {t('message.edit')}
        </button>
        {number && text.trim() ? (
          <a
            className="button primary"
            target="_blank"
            rel="noreferrer"
            href={`https://wa.me/${number}?text=${encodeURIComponent(text.trim())}`}
            onClick={() => {
              if (reminder && !reminder.notified && mark) void run('markNotified', { type: reminder.type, id: reminder.id });
              setTimeout(onClose, 0);
            }}
          >
            <Icon name="message" size={18} /> {t('message.open')}
          </a>
        ) : (
          <button className="primary" disabled>
            {t('message.open')}
          </button>
        )}
      </div>
    </Modal>
  );
}
