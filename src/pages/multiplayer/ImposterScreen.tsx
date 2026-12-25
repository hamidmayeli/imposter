import { useT } from '../../i18n/texts';
import { useNum } from '../../i18n/format';
import type { ImposterView } from '../../multiplayer/protocol';
import { SecretCard, SharedTimer } from './parts';
import type { ScreenProps } from './types';

export default function ImposterScreen({ view, actions, controls }: ScreenProps<ImposterView>) {
  const t = useT();
  const num = useNum();
  const { timer, card } = view;

  return (
    <>
      <p className="tag mt-6 mb-1 text-center">{t('round')} {num(view.round)}</p>
      <h1 className="heading mb-6 text-center text-4xl">{t(timer ? 'discussion' : 'yourCard')}</h1>

      {timer && <SharedTimer timer={timer} silent={!controls} />}

      {view.spyName !== null && (
        <p className="panel heading mt-6 mb-0 p-4 text-center text-2xl" role="status">
          {t('spyWas')} <bdi>{view.spyName}</bdi>
        </p>
      )}

      {card
        ? <SecretCard key={view.round} card={card} onSeen={actions.seen} small={timer !== null} />
        : <p className="panel mt-6 mb-0 p-6 text-center" role="status">{t('waitNextRound')}</p>}

      {!timer && (
        <p className="mt-6 text-center"><bdi dir="ltr">{num(view.seen)} / {num(view.dealt)}</bdi> {t('haveLooked')}</p>
      )}

      {controls && (
        <div className="mt-auto flex flex-col gap-4 pt-8">
          {!timer ? (
            <button type="button" className="btn btn-lg" onClick={controls.begin}>{t('startDiscussion')}</button>
          ) : (
            <>
              <button type="button" className="btn btn-alt btn-lg" onClick={controls.togglePause}>
                {t(timer.paused ? 'resume' : 'pause')}
              </button>
              <button type="button" className="btn btn-danger btn-lg" onClick={controls.revealSpy}>{t('revealSpy')}</button>
              {!view.canStart && <p className="m-0 text-center" role="status">{t('needPlayers')}</p>}
              <button type="button" className="btn btn-lg" disabled={!view.canStart} onClick={controls.nextRound}>
                {t('nextRound')}
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
