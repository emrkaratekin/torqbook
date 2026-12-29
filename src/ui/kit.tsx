import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useApp } from '../app';
import { daysUntil } from '../core/format';
import type { OrderStatus } from '../core/types';
import { storage } from '../storage';
import { Icon } from './icons';

export const Plate = ({ children, faded }: { children: string; faded?: boolean }) => {
  const { t } = useApp();
  return <span className={faded ? 'plate faded' : 'plate'}>{children || t('noPlate')}</span>;
};
export const Status = ({ value }: { value: OrderStatus }) => {
  const { t } = useApp();
  return <span className={`status status-${value}`}>{t(`status.${value}`)}</span>;
};
export const Field = ({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: ReactNode }) => (
  <label className={wide ? 'field wide' : 'field'}>
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);
export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;

export function PageHead({
  title,
  sub,
  onBack,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  onBack?: () => void;
  children?: ReactNode;
}) {
  const { t } = useApp();
  return (
    <header className="page-head">
      {onBack && (
        <button className="icon-button" onClick={onBack} aria-label={t('back')}>
          <Icon name="back" />
        </button>
      )}
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  );
}

export function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T | null;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}
export const SearchBox = ({
  id = 'search',
  value,
  onChange,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) => (
  <label className="search">
    <Icon name="search" />
    <input
      id={id}
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
    />
  </label>
);

export function Modal({ title, wide, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const { t } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : undefined}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('close')}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function useDue(): (date: string) => { text: string; tone: 'late' | 'near' | 'calm' } {
  const { t, count } = useApp();
  return (date) => {
    const n = daysUntil(date);
    return {
      text: n === 0 ? t('time.today') : count(n < 0 ? 'time.ago' : 'time.in', Math.abs(n)),
      tone: n < 0 ? 'late' : n <= 7 ? 'near' : 'calm',
    };
  };
}

export function Photo({ id, alt }: { id: string; alt: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let stale = false;
    void storage.photoUrl(id).then((u) => !stale && setUrl(u));
    return () => {
      stale = true;
    };
  }, [id]);
  return url ? <img src={url} alt={alt} /> : null;
}
/** Shrinks a photo before it is stored. */
export async function shrinkPhoto(file: File, limit = 1400): Promise<string> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('photo');
  });
  const scale = Math.min(1, limit / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(image.width * scale),
    height: Math.round(image.height * scale),
  });
  const c = canvas.getContext('2d');
  if (!c) throw new Error('photo');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** Cells that a spreadsheet would run as a formula are marked as text. */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => `"${(typeof v === 'number' ? String(v) : v.replace(/^([=+\-@\t\r])/, "'$1")).replace(/"/g, '""')}"`;
  return `\ufeff${rows.map((r) => r.map(cell).join(';')).join('\r\n')}`;
}
export function ExportButton({ name, rows }: { name: string; rows: () => (string | number)[][] }) {
  const { t, attempt } = useApp();
  return (
    <button onClick={() => attempt(() => storage.saveText(`${name}.csv`, toCsv(rows())))}>
      <Icon name="download" size={18} /> {t('exportCsv')}
    </button>
  );
}
export const LIMIT = 300;
export const ListCut = ({ total }: { total: number }) => {
  const { t } = useApp();
  return total > LIMIT ? <p className="muted">{t('listCut', { n: LIMIT })}</p> : null;
};
