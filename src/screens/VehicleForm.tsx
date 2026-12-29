import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useApp } from '../app';
import { phoneKey, plateKey, searchKey } from '../core/format';
import { BODIES, FUELS } from '../core/rules';
import type { BodyType, Fuel, VehicleKind, VehicleView } from '../core/types';
import { Icon } from '../ui/icons';
import { Choice, Field, Modal } from '../ui/kit';
import BrandPicker from './BrandPicker';

interface Form {
  kind: VehicleKind;
  body: BodyType;
  plate: string;
  make: string;
  model: string;
  year: string;
  fuel: Fuel;
  engine: string;
  inspectionDate: string;
  vin: string;
  engineNo: string;
  note: string;
  customerId: number | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  moveHistory: boolean;
}
type Patch = (patch: Partial<Form>) => void;

function OwnerFields({ form, patch, vehicle }: { form: Form; patch: Patch; vehicle?: VehicleView }) {
  const { db, t } = useApp();
  const [listOpen, setListOpen] = useState(false);
  const picked = db.customers.find((c) => c.id === form.customerId);
  if (picked) {
    const sold = vehicle?.customerId && vehicle.customerId !== picked.id && db.orders.some((o) => o.vehicleId === vehicle.id);
    return (
      <div className="wide owner">
        <div className="picked">
          <span>
            <b>{picked.name || t('unnamed')}</b>
            <small>{picked.phone || t('noPhone')}</small>
          </span>
          <button type="button" onClick={() => patch({ customerId: null, customerName: '', customerPhone: '', customerEmail: '' })}>
            {t('customer.other')}
          </button>
        </div>
        {sold && (
          <label className="check">
            <input
              id="move-history"
              type="checkbox"
              checked={form.moveHistory}
              onChange={(e) => patch({ moveHistory: e.target.checked })}
            />{' '}
            {t('vehicle.moveHistory')}
          </label>
        )}
      </div>
    );
  }
  const key = searchKey(form.customerName);
  const matches = key.length > 1 ? db.customers.filter((c) => searchKey(c.name).includes(key)).slice(0, 5) : [];
  const phone = phoneKey(form.customerPhone);
  const same = phone.length >= 9 ? db.customers.find((c) => phoneKey(c.phone) === phone) : undefined;
  const choose = (id: number) => {
    patch({ customerId: id });
    setListOpen(false);
  };
  return (
    <div className="wide owner">
      <div className="grid three">
        <div className="field suggest">
          <label htmlFor="v-customer">{t('vehicle.owner')}</label>
          <input
            id="v-customer"
            value={form.customerName}
            autoComplete="off"
            placeholder={t('customer.typeName')}
            onFocus={() => setListOpen(true)}
            onBlur={() => setTimeout(() => setListOpen(false), 150)}
            onChange={(e) => {
              patch({ customerName: e.target.value });
              setListOpen(true);
            }}
          />
          {listOpen && matches.length > 0 && (
            <ul>
              {matches.map((c) => (
                <li key={c.id}>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(c.id)}>
                    <b>{c.name}</b>
                    <small>{c.phone || t('noPhone')}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Field label={t('phone')}>
          <input
            id="v-phone"
            inputMode="tel"
            autoComplete="off"
            value={form.customerPhone}
            onChange={(e) => patch({ customerPhone: e.target.value })}
          />
        </Field>
        <Field label={t('email')}>
          <input
            id="v-email"
            type="email"
            autoComplete="off"
            value={form.customerEmail}
            onChange={(e) => patch({ customerEmail: e.target.value })}
          />
        </Field>
      </div>
      {same && (
        <div className="notice">
          <span>{t('customer.samePhone', { name: same.name || same.phone })}</span>
          <button type="button" onClick={() => choose(same.id)}>
            {t('choose')}
          </button>
        </div>
      )}
    </div>
  );
}

export default function VehicleForm({
  vehicle,
  kind,
  customerId,
  onSaved,
  onClose,
}: {
  vehicle?: VehicleView;
  kind?: VehicleKind;
  customerId?: number;
  onSaved?: (id: number) => void;
  onClose: () => void;
}) {
  const { db, t, run, go } = useApp();
  const { shop } = db.settings;
  const [form, setForm] = useState<Form>(() => {
    const first = vehicle?.kind ?? kind ?? (shop === 'motorcycle' ? 'motorcycle' : 'car');
    return {
      kind: first,
      body: BODIES[first][0],
      plate: '',
      make: '',
      model: '',
      fuel: '',
      engine: '',
      inspectionDate: '',
      vin: '',
      engineNo: '',
      note: '',
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      moveHistory: false,
      ...vehicle,
      customerId: vehicle?.customerId ?? customerId ?? null,
      year: vehicle?.year?.toString() ?? '',
    };
  });
  const [picker, setPicker] = useState<'make' | 'model' | null>(null);
  const patch: Patch = (p) => setForm((o) => ({ ...o, ...p }));
  const bind = (key: 'plate' | 'year' | 'engine' | 'inspectionDate' | 'vin' | 'engineNo' | 'note') => ({
    id: `v-${key}`,
    value: form[key],
    autoComplete: 'off',
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => patch({ [key]: e.target.value }),
  });
  const plate = plateKey(form.plate);
  const known = plate.length > 3 ? db.vehicles.find((v) => v.id !== vehicle?.id && plateKey(v.plate) === plate) : undefined;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run('saveVehicle', { ...form, id: vehicle?.id });
    if (r) {
      onClose();
      onSaved?.(r.result);
    }
  };
  const pickerButton = (key: 'make' | 'model') => (
    <div className="field">
      <span id={`l-${key}`}>{t(`vehicle.${key}`)}</span>
      <button
        type="button"
        id={`v-${key}`}
        className="select-button"
        aria-labelledby={`l-${key} v-${key}`}
        onClick={() => setPicker(key === 'model' && form.make ? 'model' : 'make')}
      >
        {form[key] || <span className="muted">{t('choose')}</span>}
        <Icon name="down" size={18} />
      </button>
    </div>
  );
  return (
    <>
      <Modal wide title={t(vehicle ? 'vehicles.edit' : 'vehicles.add')} onClose={onClose}>
        <form onSubmit={submit}>
          {!vehicle && shop === 'both' && (
            <Choice<VehicleKind>
              label={t('setup.shop')}
              value={form.kind}
              onChange={(k) => patch({ kind: k, body: BODIES[k][0], make: '', model: '' })}
              options={[
                ['car', t('kind.car')],
                ['motorcycle', t('kind.motorcycle')],
              ]}
            />
          )}
          <div className="grid three">
            <Field label={t('vehicle.plate')}>
              <input {...bind('plate')} autoFocus style={{ textTransform: 'uppercase' }} lang="en" />
            </Field>
            {pickerButton('make')}
            {pickerButton('model')}
            {known && (
              <div className="notice wide">
                <span>
                  <b>{t('vehicle.known', { plate: known.plate })}</b>{' '}
                  {[`${known.make} ${known.model}`.trim(), known.customer?.name].filter(Boolean).join(', ')}
                </span>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    onClose();
                    go({ page: 'job', vehicle: known.id });
                  }}
                >
                  {t('vehicle.knownOpen')}
                </button>
              </div>
            )}
            <OwnerFields form={form} patch={patch} vehicle={vehicle} />
            <div className="field wide">
              <span>{t('vehicle.body')}</span>
              <Choice<BodyType>
                label={t('vehicle.body')}
                value={form.body}
                onChange={(body) => patch({ body })}
                options={BODIES[form.kind].map((b) => [b, t(`body.${b}`)] as const)}
              />
            </div>
            <Field label={t('vehicle.year')}>
              <input {...bind('year')} inputMode="numeric" maxLength={4} />
            </Field>
            <Field label={t('vehicle.fuel')}>
              <select id="v-fuel" value={form.fuel} onChange={(e) => patch({ fuel: e.target.value as Fuel })}>
                <option value="">{t('choose')}</option>
                {FUELS.map((x) => (
                  <option key={x} value={x}>
                    {t(`fuel.${x}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('vehicle.engine')}>
              <input {...bind('engine')} placeholder={form.kind === 'motorcycle' ? '125' : '1.6'} />
            </Field>
            <Field label={t('vehicle.inspection')}>
              <input {...bind('inspectionDate')} type="date" />
            </Field>
            <Field label={t('vehicle.vin')}>
              <input {...bind('vin')} />
            </Field>
            <Field label={t('vehicle.engineNo')}>
              <input {...bind('engineNo')} />
            </Field>
            <Field label={t('note')} wide>
              <textarea {...bind('note')} rows={2} />
            </Field>
          </div>
          <div className="modal-foot">
            <button type="button" onClick={onClose}>
              {t('cancel')}
            </button>
            <button className="primary">{t('save')}</button>
          </div>
        </form>
      </Modal>
      {picker && (
        <BrandPicker
          kind={form.kind}
          make={picker === 'model' ? form.make : ''}
          onClose={() => setPicker(null)}
          onPick={(make, model) => {
            patch({ make, model });
            setPicker(null);
          }}
        />
      )}
    </>
  );
}
