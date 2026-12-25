import { useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import RoundTimer from '../../components/RoundTimer';
import { MaskIcon } from '../../components/icons';
import { useT } from '../../i18n/texts';
import { useNum } from '../../i18n/format';
import { groupsOf } from '../../multiplayer/roomCode';
import { joinUrl } from '../../multiplayer/transport';
import type { Card, TimerView, View } from '../../multiplayer/protocol';
import { useTheme } from '../../theme/useTheme';

export function NameForm({ button, onSubmit }: { button: string; onSubmit: (name: string) => void }) {
  const t = useT();
  const [name, setName] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) onSubmit(name);
  };
  return (
    <form className="mt-6 flex flex-1 flex-col gap-3" onSubmit={submit}>
      <label className="tag" htmlFor="player-name">{t('yourName')}</label>
      <input id="player-name" className="panel heading w-full p-4 text-2xl" dir="auto" maxLength={20}
        autoComplete="nickname" autoFocus value={name} onChange={event => setName(event.target.value)} />
      <button type="submit" className="btn btn-accent btn-lg mt-auto" disabled={!name.trim()}>{button}</button>
    </form>
  );
}

/** Black on white in every look, or cameras may not read it. */
export function RoomCode({ roomId }: { roomId: string }) {
  const t = useT();
  const num = useNum();
  const url = joinUrl(roomId);
  return (
    <section className="mt-4 text-center">
      <h2 className="heading mb-3 text-2xl">{t('scanToJoin')}</h2>
      <div className="mx-auto w-full max-w-72 bg-white p-2">
        <QRCodeSVG value={url} title={t('scanToJoin')} marginSize={4} className="block h-auto w-full" />
      </div>
      <p className="mt-3 mb-0">
        <span className="tag block">{t('roomCode')}</span>
        <span className="heading text-4xl" dir="ltr">{groupsOf(roomId).map(group => num(Number(group), 3)).join(' ')}</span>
      </p>
      <a href={url} target="_blank" rel="noreferrer" dir="ltr" className="mt-2 inline-block text-sm break-all">{url}</a>
    </section>
  );
}

export function PlayerList({ view, onRemove }: { view: View; onRemove?: (playerId: string) => void }) {
  const t = useT();
  const num = useNum();
  return (
    <section className="mt-6">
      <h2 className="tag mb-2">{t('whoIsHere')} <bdi>({num(view.players.length)})</bdi></h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {view.players.map(({ id, name, online, isHost, team }) => {
          const notes = [
            id === view.you && t('you'),
            isHost && t('host'),
            team !== null && `${t('team')} ${num(team)}`,
            !online && t('offline'),
          ].filter(Boolean).join(' · ');
          return (
            <li key={id} className={`flex min-h-12 items-center justify-between gap-3 ${online ? '' : 'opacity-60'}`}>
              <span className="min-w-0 wrap-anywhere">
                <bdi className="font-bold">{name}</bdi>{notes && <span className="text-sm"> · {notes}</span>}
              </span>
              {onRemove && !isHost && (
                <button type="button" className="btn shrink-0 text-sm" aria-label={`${t('remove')} ${name}`}
                  onClick={() => onRemove(id)}>{t('remove')}</button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Give it a `key` per round, so that a new card starts hidden. */
export function SecretCard({ card, onSeen, small = false, initiallyShown = false }: {
  card: Card; onSeen?: () => void; small?: boolean; initiallyShown?: boolean;
}) {
  const t = useT();
  const { theme } = useTheme();
  const [shown, setShown] = useState(initiallyShown);
  const flip = () => {
    if (!shown) onSeen?.();
    setShown(!shown);
  };
  const isSpy = card.kind === 'spy';
  return (
    <button type="button" className={`reveal-card panel ${small ? 'mt-6 h-auto min-h-36 gap-2' : ''}`}
      onClick={flip} aria-live="polite">
      {!shown ? (
        <>
          {small ? <span className="tag">{t('yourCard')}</span>
            : theme === 'case' ? <span className="stamp">{t('classified')}</span> : <MaskIcon />}
          <span className="heading text-2xl">{t('tapToReveal')}</span>
        </>
      ) : (
        // Word and spy cards look alike, so neighbours can't tell them apart at a glance
        <>
          <span className="tag">{t(isSpy ? 'yourRole' : 'secretWordIs')}</span>
          <bdi className={`heading ${small ? 'text-3xl' : 'text-5xl'}`}>{isSpy ? t('spyText') : card.word}</bdi>
          <span className="text-sm">{t('tapToHide')}</span>
        </>
      )}
    </button>
  );
}

/** The phones share a room, so only the host's makes sounds. */
export function SharedTimer({ timer, silent }: { timer: TimerView; silent: boolean }) {
  return <div className="timer-face"><Countdown key={timer.key} timer={timer} silent={silent} /></div>;
}

function Countdown({ timer, silent }: { timer: TimerView; silent: boolean }) {
  // the screen may appear well after the timer was received, e.g. after reconnecting
  const [msLeft] = useState(() => (timer.paused ? timer.remainingMs : Math.max(0, timer.at + timer.remainingMs - Date.now())));
  return <RoundTimer durationMinutes={msLeft / 60_000} paused={timer.paused} silent={silent} />;
}
