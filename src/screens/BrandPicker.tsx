import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app';
import { searchKey } from '../core/format';
import type { VehicleKind } from '../core/types';
import { Icon } from '../ui/icons';
import { Modal } from '../ui/kit';

type Catalog = Record<string, string[]>;
const LOAD: Record<VehicleKind, () => Promise<{ default: Catalog }>> = {
  car: () => import('../core/catalog/cars.json'),
  motorcycle: () => import('../core/catalog/motorcycles.json'),
};
const COMMON: Record<VehicleKind, string[]> = {
  car: ['Volkswagen', 'BMW', 'Mercedes-Benz', 'Audi', 'Opel', 'Ford', 'Renault', 'Peugeot', 'Toyota', 'Fiat', 'Skoda', 'Hyundai'],
  motorcycle: ['Honda', 'Yamaha', 'Kawasaki', 'Suzuki', 'BMW', 'KTM', 'Ducati', 'Triumph', 'Harley-Davidson', 'Vespa', 'Piaggio', 'Bajaj'],
};
const initial = (s: string) => {
  const c = s[0].toUpperCase().normalize('NFD')[0];
  return /\p{L}/u.test(c) ? c : '0-9';
};
/** Whole words win over beginnings, so "r6" finds "R6" before "RR 650". */
function score(name: string, key: string): number {
  const words = name.split(/[\s-]+/).map(searchKey);
  return (
    (searchKey(name) === key ? 8 : 0) +
    (words.includes(key) ? 4 : 0) +
    (searchKey(name).startsWith(key) ? 2 : 0) +
    (words.some((w) => w.startsWith(key)) ? 1 : 0)
  );
}

/** Make first, then model. Anything typed by hand is offered again next time. */
export default function BrandPicker({
  kind,
  make: first,
  onPick,
  onClose,
}: {
  kind: VehicleKind;
  make: string;
  onPick: (make: string, model: string) => void;
  onClose: () => void;
}) {
  const { db, t } = useApp();
  const [base, setBase] = useState<Catalog>({});
  const [make, setMake] = useState(first);
  const [query, setQuery] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let stale = false;
    void LOAD[kind]().then((m) => !stale && setBase(m.default));
    return () => {
      stale = true;
    };
  }, [kind]);
  const catalog = useMemo(() => {
    const all = new Map(Object.entries(base).map(([k, v]) => [k, new Set(v)]));
    for (const v of db.vehicles) {
      if (v.kind !== kind || !v.make) continue;
      const name = [...all.keys()].find((k) => searchKey(k) === searchKey(v.make)) ?? v.make;
      const models = all.get(name) ?? new Set<string>();
      if (v.model) models.add(v.model);
      all.set(name, models);
    }
    return all;
  }, [base, db.vehicles, kind]);
  const names = useMemo(
    () => [...(make ? (catalog.get(make) ?? []) : catalog.keys())].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
    [catalog, make],
  );
  const key = searchKey(query);
  const hits = key ? names.filter((n) => searchKey(n).includes(key)).sort((a, b) => score(b, key) - score(a, key)) : names;
  const groups = useMemo(() => {
    const g = new Map<string, string[]>();
    for (const n of names) g.set(initial(n), [...(g.get(initial(n)) ?? []), n]);
    return [...g];
  }, [names]);
  const choose = (name: string) => {
    if (make) return onPick(make, name);
    setMake(name);
    setQuery('');
    list.current?.scrollTo(0, 0);
    input.current?.focus();
  };
  const button = (name: string) => (
    <button key={name} type="button" onClick={() => choose(name)}>
      {name}
      {!make && <small>{catalog.get(name)?.size || ''}</small>}
    </button>
  );
  const own = query.trim();
  return (
    <Modal wide title={make ? t('picker.model', { make }) : t('picker.make')} onClose={onClose}>
      <div className="picker-top">
        {make && (
          <button
            type="button"
            onClick={() => {
              setMake('');
              setQuery('');
            }}
          >
            <Icon name="back" size={18} /> {t('picker.makes')}
          </button>
        )}
        <label className="search">
          <Icon name="search" />
          <input
            id="picker-search"
            ref={input}
            type="search"
            autoFocus
            value={query}
            placeholder={t('search')}
            aria-label={t('search')}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !own) return;
              e.preventDefault();
              choose(hits[0] ?? own);
            }}
          />
        </label>
      </div>
      {!key && groups.length > 5 && (
        <div className="letters">
          {groups.map(([letter]) => (
            <button
              key={letter}
              type="button"
              onClick={() => list.current?.querySelector(`[data-letter="${letter}"]`)?.scrollIntoView({ block: 'start' })}
            >
              {letter}
            </button>
          ))}
        </div>
      )}
      <div className="picker" ref={list}>
        {key ? (
          <section>
            <div>{hits.map(button)}</div>
          </section>
        ) : (
          <>
            {!make && (
              <section>
                <h3>{t('picker.common')}</h3>
                <div>{COMMON[kind].filter((m) => catalog.has(m)).map(button)}</div>
              </section>
            )}
            {groups.map(([letter, group]) => (
              <section key={letter} data-letter={letter}>
                <h3>{letter}</h3>
                <div>{group.map(button)}</div>
              </section>
            ))}
            {make && !names.length && <p className="muted">{t('picker.noModels')}</p>}
          </>
        )}
        {own && !hits.some((n) => searchKey(n) === key) && (
          <button type="button" className="add-own" onClick={() => choose(own)}>
            <Icon name="plus" size={18} /> {t('picker.addOwn', { v: own })}
          </button>
        )}
      </div>
      {make && (
        <div className="modal-foot">
          <button type="button" onClick={() => onPick(make, '')}>
            {t('picker.skip')}
          </button>
        </div>
      )}
    </Modal>
  );
}
