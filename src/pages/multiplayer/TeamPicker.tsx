import { useNum } from '../../i18n/format';
import { useT } from '../../i18n/texts';
import type { ConnectView } from '../../multiplayer/protocol';

export default function TeamPicker({ view, onPick }: { view: ConnectView; onPick: (team: number) => void }) {
  const t = useT();
  const num = useNum();
  return (
    <fieldset className="mt-6">
      <legend className="tag mb-3">{t('pickTeam')}</legend>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: view.settings.teams }, (_, i) => i + 1).map(team => {
          const leader = view.players.find(player => player.team === team);
          return (
            <button key={team} type="button" className="chip disabled:opacity-50" aria-pressed={leader?.id === view.you}
              disabled={leader !== undefined && leader.id !== view.you} onClick={() => onPick(team)}>
              {t('team')} {num(team)}{leader && <> · <bdi>{leader.name}</bdi></>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
