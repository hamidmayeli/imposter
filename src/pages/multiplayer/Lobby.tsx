import { useT } from '../../i18n/texts';
import type { View } from '../../multiplayer/protocol';
import { PlayerList, RoomCode } from './parts';
import TeamPicker from './TeamPicker';
import type { ScreenProps } from './types';

export default function Lobby({ view, actions, controls, roomId }: ScreenProps<View> & { roomId: string }) {
  const t = useT();
  return (
    <>
      <p className="tag mt-6 mb-0 text-center">{t(view.game === 'imposter' ? 'imposterGame' : 'connectGame')}</p>
      {controls
        ? <RoomCode roomId={roomId} />
        : <h1 className="heading mt-2 text-center text-3xl">{t('waitingForHost')}</h1>}
      {view.game === 'connect' && <TeamPicker view={view} onPick={actions.pickTeam} />}
      <PlayerList view={view} onRemove={controls?.removePlayer} />
      {controls && (
        <div className="sticky bottom-0 mt-auto bg-(--bg) pt-6 pb-2">
          {!view.canStart && <p className="mt-0 mb-3 text-center" role="status">{t(view.game === 'imposter' ? 'needPlayers' : 'needLeaders')}</p>}
          <button type="button" className="btn btn-accent btn-lg w-full" disabled={!view.canStart}
            onClick={controls.nextRound}>{t('start')}</button>
        </div>
      )}
    </>
  );
}
