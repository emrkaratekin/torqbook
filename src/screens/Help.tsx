import { useApp } from '../app';
import { PageHead } from '../ui/kit';

export default function Help() {
  const { t } = useApp();
  return (
    <>
      <PageHead title={t('nav.help')} sub={t('help.title')} />
      <ol className="steps">
        {([1, 2, 3, 4, 5, 6] as const).map((n) => (
          <li key={n}>
            <h2>{t(`help.${n}.t`)}</h2>
            <p>{t(`help.${n}.d`)}</p>
          </li>
        ))}
      </ol>
      <section className="block">
        <h2>{t('help.more')}</h2>
        <div className="questions">
          {([1, 2, 3, 4] as const).map((n) => (
            <details key={n}>
              <summary>{t(`help.q${n}`)}</summary>
              <p>{n === 4 ? t('wear.hint') : t(`help.a${n}`)}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
