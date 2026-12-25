import { useNum } from '../../i18n/format';
import { useT } from '../../i18n/texts';
import type { ConnectView } from '../../multiplayer/protocol';
import { SecretCard, SharedTimer } from './parts';
import TeamPicker from './TeamPicker';
import type { ScreenProps } from './types';

export default function ConnectScreen({ view, actions, controls }: ScreenProps<ConnectView>) {
  const t = useT();
  const num = useNum();
  const { phase, timer, card, players, activeTeam, nextTeam, settings } = view;

  const myTeam = players.find(player => player.id === view.you)?.team ?? null;
  const leaderOf = (team: number) => players.find(player => player.team === team);
  const freeTeam = Array.from({ length: settings.teams }, (_, i) => i + 1).some(team => !leaderOf(team));
  const teamLabel = (team: number) => {
    const leader = leaderOf(team);
    return <>{t('team')} {num(team)}{leader && <> · <bdi>{leader.name}</bdi></>}</>;
  };
  const myTurn = phase === 'turn' && myTeam === activeTeam;

  return (
    <>
      <p className="tag mt-6 mb-1 text-center">{t('connectGame')}</p>
      <h1 className="heading mb-6 text-center text-4xl">{t('round')} {num(view.round)}</h1>

      {phase === 'turn' && timer && (
        <>
          <h2 className="heading mt-0 mb-4 text-center text-2xl">{teamLabel(activeTeam)}</h2>
          <SharedTimer timer={timer} silent={!controls} />
          {myTurn && <p className="heading mt-4 mb-0 text-center text-2xl" role="status">{t('yourTurn')}</p>}
          <div className="mt-6 flex gap-4">
            {controls && (
              <button type="button" className="btn btn-alt btn-lg flex-1" onClick={controls.togglePause}>
                {t(timer.paused ? 'resume' : 'pause')}
              </button>
            )}
            {(controls || myTurn) && (
              <button type="button" className="btn btn-danger btn-lg flex-1" onClick={actions.skip}>{t('skip')}</button>
            )}
          </div>
        </>
      )}

      {phase === 'gap' && timer && (
        <>
          <h2 className="heading mt-0 mb-4 text-center text-2xl">{t('nextTeamIn')}</h2>
          <SharedTimer timer={timer} silent />
          {/* announced once, not every second */}
          <p className="mt-4 mb-0 text-center" role="status">{t('team')} {num(nextTeam)} {t('prepares')}</p>
        </>
      )}

      {card && (
        // The word is on show before the turns, then hidden from the team
        <SecretCard key={`${view.round}-${phase === 'word'}`} card={card} small={phase !== 'word'} initiallyShown={phase === 'word'} />
      )}
      {!card && myTeam !== null && <p className="panel mt-6 mb-0 p-6 text-center" role="status">{t('waitNextRound')}</p>}
      {myTeam === null && freeTeam && <TeamPicker view={view} onPick={actions.pickTeam} />}
      {!card && !controls && phase === 'word' && <p className="mt-6 text-center">{t('waitingForHost')}</p>}

      {controls && (
        <div className="mt-auto flex flex-col gap-4 pt-8">
          {phase === 'word' && (
            <button type="button" className="btn btn-accent btn-lg" onClick={controls.begin}>{t('startRound')}</button>
          )}
          {!view.canStart && <p className="m-0 text-center" role="status">{t('needLeaders')}</p>}
          <button type="button" className="btn btn-lg" disabled={!view.canStart} onClick={controls.nextRound}>
            {t('nextRound')}
          </button>
        </div>
      )}
    </>
  );
}
