import { lazy, Suspense, useState } from 'react';
import { useApp } from '../app';
import { REGION } from '../core/regions';
import { CURRENCIES, LOCALES } from '../core/rules';
import { ACTION_COLOR } from '../core/zones';
import type { Currency, DistanceUnit, Locale, ShopKind } from '../core/types';
import { LANGUAGES } from '../i18n';
import { storage } from '../storage';
import { Logo } from '../ui/icons';
import { Choice, Field } from '../ui/kit';

const Stage = lazy(() => import('../three/Stage'));
const SHOWCASE = {
  car: {
    engine: ACTION_COLOR.replaced,
    frontRightDoor: ACTION_COLOR.painted,
    frontBrake: ACTION_COLOR.checked,
    frontSuspension: ACTION_COLOR.repaired,
  },
  motorcycle: { engine: ACTION_COLOR.replaced, fork: ACTION_COLOR.repaired, drive: ACTION_COLOR.checked },
};

export default function Setup() {
  const { t, locale, setLocale, run, attempt, replaceDb, toast } = useApp();
  const [step, setStep] = useState<'welcome' | 'details'>('welcome');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ shop: 'both' as ShopKind, name: '', contact: '', phone: '', email: '', bays: '4', hourlyRate: '' });
  // Null until someone changes it, so switching the language still brings the matching region along.
  const [region, setRegion] = useState<(typeof REGION)[Locale] | null>(null);
  const current = region ?? REGION[locale];
  const patch = (p: Partial<typeof form>) => setForm((o) => ({ ...o, ...p }));
  const text = (key: 'name' | 'contact' | 'phone' | 'email' | 'bays' | 'hourlyRate', label: string, more: object = {}) => (
    <Field label={label}>
      <input id={`setup-${key}`} value={form[key]} onChange={(e) => patch({ [key]: e.target.value })} {...more} />
    </Field>
  );
  const guard = async (work: () => Promise<unknown>) => {
    setBusy(true);
    await attempt(work);
    setBusy(false);
  };
  return (
    <div className="setup">
      <div className="setup-stage">
        <Suspense fallback={null}>
          {form.shop === 'motorcycle' ? (
            <Stage key="m" body="naked" layer="mechanical" colors={SHOWCASE.motorcycle} spin />
          ) : (
            <Stage key="c" body="sedan" layer="mechanical" colors={SHOWCASE.car} spin />
          )}
        </Suspense>
      </div>
      <div className="setup-side">
        <header>
          <span className="wordmark">
            <Logo /> Torqbook
          </span>
        </header>
        {step === 'welcome' ? (
          <section>
            <h1>{t('setup.welcome')}</h1>
            <p className="lead">{t('setup.intro')}</p>
            <div className="languages" role="group" aria-label={t('setup.language')}>
              {LOCALES.map((l) => (
                <button key={l} lang={l} aria-pressed={locale === l} onClick={() => setLocale(l)}>
                  {LANGUAGES[l]}
                </button>
              ))}
            </div>
            <div className="setup-actions">
              <button
                className="primary big"
                disabled={busy}
                onClick={() => guard(async () => replaceDb(await storage.loadSample({ locale, shop: 'both', ...REGION[locale] })))}
              >
                {t('setup.demo')}
              </button>
              <button className="big" onClick={() => setStep('details')}>
                {t('setup.start')}
              </button>
            </div>
            <button
              className="link"
              onClick={() =>
                guard(async () => {
                  const db = await storage.importBackup();
                  if (!db) return;
                  replaceDb(db);
                  toast(t('settings.restored'));
                })
              }
            >
              {t('setup.restore')}
            </button>
          </section>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              await run('setup', { ...form, ...current, locale });
              setBusy(false);
            }}
          >
            <h1>{t('setup.details')}</h1>
            <div className="field">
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
            <div className="grid">
              {text('name', t('settings.shopName'), { required: true, autoFocus: true })}
              {text('contact', t('settings.contact'))}
              {text('phone', t('phone'), { inputMode: 'tel' })}
              {text('email', t('email'), { type: 'email' })}
              <Field label={t('settings.currency')}>
                <select
                  id="setup-currency"
                  value={current.currency}
                  onChange={(e) => setRegion({ ...current, currency: e.target.value as Currency })}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label={t('settings.distance')}>
                <select
                  id="setup-distance"
                  value={current.distance}
                  onChange={(e) => setRegion({ ...current, distance: e.target.value as DistanceUnit })}
                >
                  <option>km</option>
                  <option>mi</option>
                </select>
              </Field>
              <Field label={`${t('settings.dial')} (+)`}>
                <input
                  id="setup-dial"
                  inputMode="numeric"
                  value={current.dialCode}
                  onChange={(e) => setRegion({ ...current, dialCode: e.target.value })}
                />
              </Field>
              {text('bays', t('settings.bays'), { type: 'number', min: 1, max: 99 })}
              {text('hourlyRate', t('settings.rate'), { inputMode: 'decimal' })}
            </div>
            <div className="setup-actions">
              <button type="button" className="big" onClick={() => setStep('welcome')}>
                {t('back')}
              </button>
              <button className="primary big" disabled={busy}>
                {t('setup.finish')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
