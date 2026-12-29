import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useApp } from '../app';
import { today } from '../core/format';
import { fillTemplate, isTemplate, TOKENS } from '../core/message';
import { CURRENCIES, LOCALES, TEMPLATES } from '../core/rules';
import type { Currency, DistanceUnit, Settings as SettingsData, ShopKind, Theme } from '../core/types';
import { LANGUAGES } from '../i18n';
import { storage } from '../storage';
import { Icon } from '../ui/icons';
import { Choice, Field, PageHead, shrinkPhoto } from '../ui/kit';

type Form = Omit<SettingsData, 'bays' | 'monthlyTarget' | 'hourlyRate'> & { bays: string; monthlyTarget: string; hourlyRate: string };
type TextKey =
  'name' | 'contact' | 'phone' | 'email' | 'taxId' | 'dialCode' | 'bays' | 'monthlyTarget' | 'hourlyRate' | 'address' | 'receiptNote';
const toForm = (s: SettingsData): Form => ({
  ...s,
  bays: String(s.bays),
  monthlyTarget: s.monthlyTarget ? String(s.monthlyTarget) : '',
  hourlyRate: s.hourlyRate ? String(s.hourlyRate) : '',
});

function Templates({ form, patch }: { form: Form; patch: (p: Partial<Form>) => void }) {
  const { t, f } = useApp();
  const [selected, setSelected] = useState<string>('ready');
  const area = useRef<HTMLTextAreaElement>(null);
  const own = form.customTemplates.find((c) => c.id === selected);
  const text = own ? own.text : isTemplate(selected) ? form.templates[selected] || t(`template.text.${selected}`) : '';
  const editOwn = (p: { name?: string; text?: string }) =>
    patch({ customTemplates: form.customTemplates.map((c) => (c.id === selected ? { ...c, ...p } : c)) });
  const write = (value: string) => (own ? editOwn({ text: value }) : patch({ templates: { ...form.templates, [selected]: value } }));
  const insert = (token: string) => {
    const el = area.current;
    if (!el) return;
    const mark = `{${token}}`;
    const at = el.selectionStart + mark.length;
    write(text.slice(0, el.selectionStart) + mark + text.slice(el.selectionEnd));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at, at);
    });
  };
  const preview = fillTemplate(text, {
    customer: 'Anna Nowak',
    plate: 'WX 41 KLM',
    vehicle: 'Volkswagen Golf',
    date: f.date(today()),
    total: f.money(450),
    due: f.money(150),
    shop: form.name,
  });
  return (
    <section className="block" id="templates">
      <h2>{t('settings.templates')}</h2>
      <div className="tabs" role="group" aria-label={t('settings.templates')}>
        {[
          ...TEMPLATES.map((id) => [id as string, t(`template.${id}`)] as const),
          ...form.customTemplates.map((c) => [c.id, c.name || t('unnamed')] as const),
        ].map(([id, name]) => (
          <button key={id} type="button" aria-pressed={selected === id} onClick={() => setSelected(id)}>
            {name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            const id = crypto.randomUUID();
            patch({ customTemplates: [...form.customTemplates, { id, name: t('settings.ownMessage'), text: '{customer}, ' }] });
            setSelected(id);
          }}
        >
          <Icon name="plus" size={16} /> {t('settings.ownMessage')}
        </button>
      </div>
      <div className="grid">
        <div className="template-edit">
          {own && (
            <div className="inline-form">
              <input
                id="template-name"
                aria-label={t('settings.messageName')}
                value={own.name}
                maxLength={40}
                onChange={(e) => editOwn({ name: e.target.value })}
              />
              <button
                type="button"
                onClick={() => {
                  patch({ customTemplates: form.customTemplates.filter((c) => c.id !== selected) });
                  setSelected('ready');
                }}
              >
                {t('delete')}
              </button>
            </div>
          )}
          <Field label={t('message.text')}>
            <textarea id="template-text" ref={area} rows={6} value={text} onChange={(e) => write(e.target.value)} />
          </Field>
          <div className="tokens">
            <span>{t('settings.insert')}:</span>
            {TOKENS.map((token) => (
              <button key={token} type="button" onClick={() => insert(token)}>
                {t(`token.${token}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span>{t('settings.preview')}</span>
          <p className="bubble">{preview}</p>
        </div>
      </div>
    </section>
  );
}

export default function Settings() {
  const { db, t, run, attempt, toast, ask, path, version, replaceDb } = useApp();
  const [form, setForm] = useState(() => toForm(db.settings));
  const patch = (p: Partial<Form>) => setForm((o) => ({ ...o, ...p }));
  const field = (key: TextKey, label: string, more: object = {}, hint?: string) => (
    <Field label={label} hint={hint}>
      <input
        id={`s-${key}`}
        value={form[key]}
        onChange={(e: ChangeEvent<HTMLInputElement>) => patch({ [key]: e.target.value })}
        {...more}
      />
    </Field>
  );
  const restore = async () => {
    if (!(await ask({ title: t('settings.restore'), text: t('settings.restoreText'), confirm: t('settings.restore') }))) return;
    const next = await attempt(() => storage.importBackup());
    if (!next) return;
    replaceDb(next);
    setForm(toForm(next.settings));
    toast(t('settings.restored'));
  };
  return (
    <>
      <PageHead title={t('nav.settings')} />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run('saveSettings', form)) toast(t('settings.saved'));
        }}
      >
        <section className="block first">
          <h2>{t('settings.region')}</h2>
          <div className="grid four">
            <Field label={t('setup.language')}>
              <select id="s-locale" value={form.locale} onChange={(e) => patch({ locale: LOCALES.find((l) => l === e.target.value) })}>
                {LOCALES.map((l) => (
                  <option key={l} value={l}>
                    {LANGUAGES[l]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('settings.currency')}>
              <select id="s-currency" value={form.currency} onChange={(e) => patch({ currency: e.target.value as Currency })}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label={t('settings.distance')}>
              <select id="s-distance" value={form.distance} onChange={(e) => patch({ distance: e.target.value as DistanceUnit })}>
                <option>km</option>
                <option>mi</option>
              </select>
            </Field>
            {field('dialCode', `${t('settings.dial')} (+)`, { inputMode: 'numeric' })}
          </div>
        </section>
        <section className="block">
          <h2>{t('setup.details')}</h2>
          <div className="grid">
            <div className="field wide">
              <span>{t('setup.shop')}</span>
              <Choice<ShopKind>
                label={t('setup.shop')}
                value={form.shop}
                onChange={(shop) => patch({ shop })}
                options={[
                  ['car', t('kind.car')],
                  ['motorcycle', t('kind.motorcycle')],
                  ['both', t('kind.both')],
                ]}
              />
            </div>
            {field('name', t('settings.shopName'), { required: true })}
            {field('contact', t('settings.contact'))}
            {field('phone', t('phone'), { inputMode: 'tel' })}
            {field('email', t('email'), { type: 'email' })}
            {field('taxId', t('settings.tax'))}
            <div className="field">
              <span>{t('settings.logo')}</span>
              <div className="actions">
                {form.logo && <img className="logo-preview" src={form.logo} alt={t('settings.logo')} />}
                <label className="button">
                  {t('choose')}
                  <input
                    id="s-logo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void attempt(async () => patch({ logo: await shrinkPhoto(file, 400) }));
                    }}
                  />
                </label>
                {form.logo && (
                  <button type="button" onClick={() => patch({ logo: '' })}>
                    {t('remove')}
                  </button>
                )}
              </div>
            </div>
            <Field label={t('settings.address')}>
              <textarea id="s-address" rows={2} value={form.address} onChange={(e) => patch({ address: e.target.value })} />
            </Field>
            <Field label={t('settings.receiptNote')}>
              <textarea id="s-receipt" rows={2} value={form.receiptNote} onChange={(e) => patch({ receiptNote: e.target.value })} />
            </Field>
          </div>
        </section>
        <section className="block">
          <h2>{t('settings.gauges')}</h2>
          <div className="grid three">
            {field('bays', t('settings.bays'), { type: 'number', min: 1, max: 99 })}
            {field('monthlyTarget', t('settings.target'), { inputMode: 'decimal' }, t('settings.targetHint'))}
            {field('hourlyRate', t('settings.rate'), { inputMode: 'decimal' })}
          </div>
        </section>
        <Templates form={form} patch={patch} />
        <section className="block">
          <h2>{t('settings.theme')}</h2>
          <Choice<Theme>
            label={t('settings.theme')}
            value={form.theme}
            onChange={(theme) => patch({ theme })}
            options={[
              ['system', t('theme.system')],
              ['light', t('theme.light')],
              ['dark', t('theme.dark')],
            ]}
          />
        </section>
        <button className="primary big">{t('save')}</button>
      </form>
      <section className="block">
        <h2>{t('settings.data')}</h2>
        <p className="muted">{path ? t('settings.dataDesktop', { path }) : t('settings.dataWeb')}</p>
        <div className="actions">
          <button onClick={() => attempt(() => storage.exportBackup())}>
            <Icon name="download" size={18} /> {t('settings.backup')}
          </button>
          <button onClick={restore}>{t('settings.restore')}</button>
          {storage.openFolder && <button onClick={() => attempt(async () => storage.openFolder?.())}>{t('settings.openFolder')}</button>}
        </div>
        <p className="muted fine">{t('settings.moveHint')}</p>
      </section>
      <p className="muted fine">{t('settings.version', { v: version })}</p>
    </>
  );
}
