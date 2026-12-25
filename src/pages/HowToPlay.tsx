import { Link, useParams } from 'react-router-dom';
import { useT } from '../i18n/texts';
import { useNum } from '../i18n/format';
import { Screen, TopBar } from '../components/ui';

export default function HowToPlay() {
  const t = useT();
  const { game } = useParams<{ game: string }>();
  const stepsByGame = t('howToPlaySteps') as Record<string, string[]>;
  const introByGame = t('howToPlayIntro') as Record<string, string>;
  const names: Record<string, string> = { Imposter: t('imposterGame'), Connect: t('connectGame') };
  const steps = (game && stepsByGame[game]) || [];

  return (
    <Screen>
      <TopBar />
      <h1 className="heading mt-6 text-4xl">{t('howToPlay')}</h1>

      <nav className="mt-4 flex gap-3">
        {Object.keys(stepsByGame).map(id => (
          <Link key={id} to={`/how-to-play/${id}`} replace aria-current={id === game ? 'page' : undefined}
            className={`btn flex-1 ${id === game ? 'btn-alt' : ''}`}>
            {names[id] ?? id}
          </Link>
        ))}
      </nav>

      {steps.length === 0 ? (
        <p className="mt-6 font-bold text-(--accent)">{t('invalidGame')}</p>
      ) : (
        <>
          <p className="mt-6 text-lg leading-relaxed">{introByGame[game!]}</p>
          <h2 className="heading mt-4 mb-4 text-2xl">{t('howToPlayStepsTitle')}</h2>
          <Steps steps={steps} />
          <h2 className="heading mt-8 mb-4 text-2xl">{t('ownPhones')}</h2>
          <Steps steps={t('ownPhonesSteps')} />
        </>
      )}
    </Screen>
  );
}

function Steps({ steps }: { steps: string[] }) {
  const num = useNum();
  return (
    <ol className="m-0 flex list-none flex-col gap-4 p-0">
      {steps.map((step, i) => (
        <li key={i} className="panel flex gap-4 p-4">
          <span className="heading text-2xl">{num(i + 1)}</span>
          <p className="m-0 flex-1 leading-relaxed">{step}</p>
        </li>
      ))}
    </ol>
  );
}
