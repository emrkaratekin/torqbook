import { useMemo, useState } from 'react';
import { useApp } from '../app';
import { reminders } from '../core/selectors';
import { Icon } from '../ui/icons';
import { Choice, Empty, PageHead, Plate, useDue } from '../ui/kit';

type Tab = 'todo' | 'done';
export default function Reminders() {
  const { db, t, f, go, run, open } = useApp();
  const due = useDue();
  const [tab, setTab] = useState<Tab>('todo');
  const list = useMemo(() => reminders(db), [db]).filter((r) => r.notified === (tab === 'done'));
  return (
    <>
      <PageHead title={t('nav.reminders')} />
      <div className="filters">
        <Choice<Tab>
          label={t('nav.reminders')}
          value={tab}
          onChange={setTab}
          options={[
            ['todo', t('reminders.todo')],
            ['done', t('reminders.done')],
          ]}
        />
      </div>
      {list.length ? (
        <ul className="rows">
          {list.map((r) => (
            <li key={r.type + r.id}>
              <button className="row" onClick={() => go({ page: 'vehicle', id: r.vehicle.id })}>
                <Plate>{r.vehicle.plate}</Plate>
                <span className="row-main">
                  <b>{r.vehicle.customer?.name || `${r.vehicle.make} ${r.vehicle.model}`}</b>
                  <small>
                    {t(`reminder.${r.type}`)}, {f.date(r.date)}
                    {r.odometer !== null && `, ${f.distance(r.odometer)}`}
                  </small>
                </span>
                <span className={`due ${due(r.date).tone}`}>{due(r.date).text}</span>
              </button>
              <span className="actions">
                {r.notified ? (
                  <button onClick={() => run('markNotified', { type: r.type, id: r.id, undo: true })}>{t('undo')}</button>
                ) : (
                  <>
                    <button onClick={() => open({ type: 'message', vehicle: r.vehicle, template: r.type })}>
                      <Icon name="message" size={18} /> {t('job.message')}
                    </button>
                    <button onClick={() => run('markNotified', { type: r.type, id: r.id })}>{t('reminders.done')}</button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{tab === 'todo' ? t('reminders.empty') : t('noMatch')}</Empty>
      )}
    </>
  );
}
