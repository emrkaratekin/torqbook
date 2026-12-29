import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppContext } from './app';
import type { AppState, Dialog, Page, Question, Route } from './app';
import { createFormatter, daysUntil } from './core/format';
import { LOCALES, RuleError } from './core/rules';
import { isLow, reminders, toView } from './core/selectors';
import type { Database, Locale } from './core/types';
import { createTranslator, english, LANGUAGES, loadDictionary } from './i18n';
import type { Dictionary, MessageKey } from './i18n';
import Customers, { CustomerDetail, CustomerForm } from './screens/Customers';
import Dashboard from './screens/Dashboard';
import Help from './screens/Help';
import JobEditor from './screens/JobEditor';
import Jobs, { PickVehicle } from './screens/Jobs';
import MessageDialog from './screens/MessageDialog';
import Parts, { PartForm } from './screens/Parts';
import Receipt from './screens/Receipt';
import Reminders from './screens/Reminders';
import Settings from './screens/Settings';
import Setup from './screens/Setup';
import Vehicles, { VehicleDetail } from './screens/Vehicles';
import { storage } from './storage';
import type { LoadResult } from './storage';
import { Icon, Logo } from './ui/icons';
import { Modal } from './ui/kit';

const VehicleForm = lazy(() => import('./screens/VehicleForm'));
const MENU = ['dashboard', 'jobs', 'vehicles', 'customers', 'parts', 'reminders', 'settings', 'help'] as const satisfies readonly Page[];
const PAGES: readonly string[] = [...MENU, 'job', 'vehicle', 'customer'];
const PARENT: Partial<Record<Page, Page>> = { job: 'jobs', vehicle: 'vehicles', customer: 'customers' };

/** Routes live in the address, so the back button and links work: #/job/12, #/jobs/unpaid. */
function readRoute(): Route {
  const [page, arg, extra] = location.hash.replace(/^#\/?/, '').split('/');
  if (!PAGES.includes(page)) return { page: 'dashboard' };
  if (arg === 'new') return { page: page as Page, vehicle: Number(extra) || undefined };
  return /^\d+$/.test(arg ?? '') ? { page: page as Page, id: Number(arg) } : { page: page as Page, tab: arg };
}
const writeRoute = (r: Route): string =>
  `#/${[r.page, r.id ?? (r.page === 'job' ? 'new' : r.tab), r.vehicle].filter((x) => x !== undefined).join('/')}`;

function browserLocale(): Locale {
  const wanted = navigator.languages.map((l) => l.slice(0, 2));
  return LOCALES.find((l) => l === wanted[0]) ?? 'en';
}

export default function App() {
  const [loaded, setLoaded] = useState<LoadResult | null>(null);
  const [data, setData] = useState<Database | null>(null);
  const [chosen, setChosen] = useState<Locale | null>(null);
  const [language, setLanguage] = useState<{ locale: Locale; dict: Dictionary }>({ locale: 'en', dict: english });
  const [route, setRoute] = useState(readRoute);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [question, setQuestion] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean; id: number } | null>(null);
  const [broken, setBroken] = useState('');
  const dirty = useRef(false);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    storage.load().then(
      (r) => {
        setLoaded(r);
        setData(r.db);
      },
      (e: unknown) => setBroken(e instanceof RuleError ? english.messages[`error.${e.code}`] : english.messages['error.storage']),
    );
    return storage.onChange(setData);
  }, []);

  const locale = data?.settings.ready ? data.settings.locale : (chosen ?? browserLocale());
  useEffect(() => {
    let stale = false;
    void loadDictionary(locale).then((dict) => !stale && setLanguage({ locale, dict }));
    return () => {
      stale = true;
    };
  }, [locale]);
  useEffect(() => {
    document.documentElement.lang = language.locale;
  }, [language]);
  const theme = data?.settings.theme ?? 'system';
  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(id);
  }, [notice]);

  const tr = useMemo(() => createTranslator(language.locale, language.dict), [language]);
  const view = useMemo(() => (data ? toView(data) : null), [data]);
  const settings = data?.settings;
  const f = useMemo(
    () => createFormatter(language.locale, settings?.currency ?? 'EUR', settings?.distance ?? 'km'),
    [language.locale, settings?.currency, settings?.distance],
  );

  const toast = useCallback((text: string, bad?: boolean) => setNotice({ text, bad, id: Date.now() }), []);
  const ask = useCallback((q: Question) => new Promise<boolean>((answer) => setQuestion({ ...q, answer })), []);
  const attempt = useCallback(
    async <T,>(work: () => Promise<T>): Promise<T | null> => {
      try {
        return await work();
      } catch (e) {
        const key: MessageKey =
          e instanceof RuleError ? `error.${e.code}` : e instanceof Error && e.message === 'photo' ? 'error.photo' : 'error.storage';
        toast(tr.t(key, e instanceof RuleError ? e.params : {}), true);
        return null;
      }
    },
    [toast, tr],
  );
  const run = useCallback<AppState['run']>(
    (name, input) =>
      attempt(async () => {
        const r = await storage.run(name, input);
        setData(r.db);
        return { result: r.result };
      }),
    [attempt],
  );
  const mayLeave = useCallback(
    async () => !dirty.current || (await ask({ title: tr.t('job.unsaved'), text: tr.t('job.unsavedText'), confirm: tr.t('job.leave') })),
    [ask, tr],
  );
  const show = useCallback((r: Route) => {
    dirty.current = false;
    setRoute(r);
    main.current?.scrollTo(0, 0);
  }, []);
  const go = useCallback(
    async (r: Route, replace = false) => {
      if (!(await mayLeave())) return;
      if (writeRoute(r) !== location.hash) history[replace ? 'replaceState' : 'pushState'](null, '', writeRoute(r));
      show(r);
    },
    [mayLeave, show],
  );
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    const onPop = async () => {
      const next = readRoute();
      if (writeRoute(next) === writeRoute(routeRef.current)) return;
      if (dirty.current) {
        // Stay where we are until the question is answered.
        history.pushState(null, '', writeRoute(routeRef.current));
        if (!(await mayLeave())) return;
        history.replaceState(null, '', writeRoute(next));
      }
      show(next);
    };
    const onUnload = (e: BeforeUnloadEvent) => dirty.current && e.preventDefault();
    window.addEventListener('popstate', onPop);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [mayLeave, show]);

  if (broken) return <div className="center">{broken}</div>;
  if (!loaded || !data || !view) return <div className="center">{tr.t('loading')}</div>;

  const app: AppState = {
    ...tr,
    f,
    db: view,
    version: loaded.version,
    path: loaded.path,
    run,
    attempt,
    go,
    ask,
    toast,
    dirty,
    open: setDialog,
    setLocale: setChosen,
    replaceDb: (db) => {
      setData(db);
      show({ page: 'dashboard' });
      history.replaceState(null, '', '#/dashboard');
    },
  };
  const { t } = tr;
  const closeDialog = () => setDialog(null);

  const screen = (): ReactNode => {
    const vehicle = view.vehicles.find((v) => v.id === (route.page === 'job' ? route.vehicle : route.id));
    switch (route.page) {
      case 'jobs':
        return <Jobs key={route.tab} tab={route.tab} />;
      case 'job': {
        const order = view.orders.find((o) => o.id === route.id);
        if (order) return <JobEditor key={order.id} order={order} vehicle={order.vehicle} />;
        return vehicle ? <JobEditor key={`new-${vehicle.id}`} vehicle={vehicle} /> : <PickVehicle />;
      }
      case 'vehicles':
        return <Vehicles />;
      case 'vehicle':
        return vehicle ? <VehicleDetail key={vehicle.id} vehicle={vehicle} /> : <Vehicles />;
      case 'customers':
        return <Customers />;
      case 'customer':
        return <CustomerDetail id={route.id ?? 0} />;
      case 'parts':
        return <Parts key={route.tab} tab={route.tab} />;
      case 'reminders':
        return <Reminders />;
      case 'settings':
        return <Settings />;
      case 'help':
        return <Help />;
      default:
        return <Dashboard />;
    }
  };
  const badges: Partial<Record<Page, number>> = {
    reminders: reminders(view).filter((r) => !r.notified && daysUntil(r.date) <= 7).length,
    parts: view.parts.filter(isLow).length,
  };
  const activePage = PARENT[route.page] ?? route.page;
  const startOver = async () => {
    if (!(await ask({ title: t('demo.clear'), text: t('demo.clearText'), confirm: t('demo.clear') }))) return;
    const db = await attempt(() => storage.clear());
    if (db) {
      setChosen(language.locale);
      app.replaceDb(db);
    }
  };

  return (
    <AppContext.Provider value={app}>
      {!settings?.ready ? (
        <Setup />
      ) : (
        <div className="frame">
          <aside>
            <button className="brand" onClick={() => go({ page: 'dashboard' })}>
              {settings.logo ? <img src={settings.logo} alt="" /> : <Logo />}
              <span>
                <b>{settings.name}</b>
                <small>Torqbook</small>
              </span>
            </button>
            <button className="new-job" onClick={() => go({ page: 'job' })}>
              <Icon name="plus" /> <span>{t('newJob')}</span>
            </button>
            <nav>
              {MENU.map((page) => (
                <button key={page} aria-current={activePage === page ? 'page' : undefined} onClick={() => go({ page })}>
                  <Icon name={page} />
                  <span>{t(`nav.${page}`)}</span>
                  {Boolean(badges[page]) && <i>{badges[page]}</i>}
                </button>
              ))}
            </nav>
            <label className="language">
              <span className="sr-only">{t('setup.language')}</span>
              <select
                id="language"
                value={settings.locale}
                onChange={(e) => run('saveSettings', { locale: LOCALES.find((l) => l === e.target.value) })}
              >
                {LOCALES.map((l) => (
                  <option key={l} value={l}>
                    {LANGUAGES[l]}
                  </option>
                ))}
              </select>
            </label>
            <p className="where">{t(storage.kind === 'desktop' ? 'storedDesktop' : 'storedLocal')}</p>
          </aside>
          <main ref={main}>
            {data.demo && (
              <div className="demo">
                <span>{t('demo.banner')}</span>
                <button onClick={startOver}>{t('demo.clear')}</button>
              </div>
            )}
            {loaded.warning && <div className="notice">{loaded.warning}</div>}
            {screen()}
          </main>
        </div>
      )}
      <Suspense fallback={null}>
        {dialog?.type === 'vehicle' && <VehicleForm {...dialog} onClose={closeDialog} />}
        {dialog?.type === 'customer' && <CustomerForm {...dialog} onClose={closeDialog} />}
        {dialog?.type === 'part' && <PartForm {...dialog} onClose={closeDialog} />}
        {dialog?.type === 'message' && <MessageDialog {...dialog} onClose={closeDialog} />}
        {dialog?.type === 'receipt' && <Receipt {...dialog} onClose={closeDialog} />}
      </Suspense>
      {question && (
        <Modal
          title={question.title}
          onClose={() => {
            question.answer(false);
            setQuestion(null);
          }}
        >
          <p>{question.text}</p>
          <div className="modal-foot">
            <button
              onClick={() => {
                question.answer(false);
                setQuestion(null);
              }}
            >
              {t('cancel')}
            </button>
            <button
              className="danger"
              onClick={() => {
                question.answer(true);
                setQuestion(null);
              }}
            >
              {question.confirm}
            </button>
          </div>
        </Modal>
      )}
      {notice && <Toast key={notice.id} {...notice} onClose={() => setNotice(null)} close={t('close')} />}
    </AppContext.Provider>
  );
}

/** A popover sits in the top layer, so it stays visible above an open dialog. */
function Toast({ text, bad, onClose, close }: { text: string; bad?: boolean; onClose: () => void; close: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showPopover();
    return () => el?.hidePopover();
  }, []);
  return (
    <div ref={ref} popover="manual" className={bad ? 'toast bad' : 'toast'} role={bad ? 'alert' : 'status'}>
      {text}
      <button onClick={onClose} aria-label={close}>
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
