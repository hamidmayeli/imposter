import { useEffect, useState, useSyncExternalStore } from 'react';
import { useWakeLock } from '../../components/useWakeLock';
import { Screen, TopBar } from '../../components/ui';
import { useT, type LanguageKey } from '../../i18n/texts';
import { createGuestSession, savedName, type GuestStatus } from '../../multiplayer/guestSession';
import { openGuest } from '../../multiplayer/transport';
import GameView from './GameView';
import { NameForm } from './parts';

const problems = {
  service: 'netService',
  'not-found': 'netNotFound',
  unsupported: 'netUnsupported',
  lost: 'netLost',
  full: 'roomFull',
  removed: 'removedByHost',
  replaced: 'openElsewhere',
  version: 'wrongVersion',
  ended: 'roomEnded',
} as const satisfies Partial<Record<GuestStatus, LanguageKey>>;

const isProblem = (status: GuestStatus): status is keyof typeof problems => status in problems;

export default function Join({ roomId }: { roomId: string }) {
  const t = useT();
  // someone who comes back needn't give their name again
  const [name, setName] = useState(() => savedName(roomId));
  if (name !== null) return <Room roomId={roomId} name={name} />;
  return (
    <Screen>
      <TopBar />
      <NameForm button={t('join')} onSubmit={setName} />
    </Screen>
  );
}

function Room({ roomId, name }: { roomId: string; name: string }) {
  const t = useT();
  const [session] = useState(() => createGuestSession({ roomId, name, open: openGuest }));
  const { status, view } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  useWakeLock(status === 'joined' || status === 'reconnecting');

  useEffect(() => {
    session.start();
    return () => session.close();
  }, [session]);

  if (isProblem(status)) {
    return (
      <Screen>
        <TopBar />
        <p className="panel mt-8 p-6" role="alert">{t(problems[status])}</p>
        {(status === 'lost' || status === 'service' || status === 'not-found') && (
          <button type="button" className="btn btn-accent btn-lg" onClick={session.retry}>{t('tryAgain')}</button>
        )}
      </Screen>
    );
  }
  if (!view) {
    return (
      <Screen>
        <TopBar />
        <p className="mt-8 text-center" role="status">{t('connecting')}</p>
      </Screen>
    );
  }
  return (
    <Screen tone={view.phase === 'lobby' ? undefined : view.timer ? 'timer' : 'reveal'}>
      <TopBar confirmLeave={t('leaveGuest')} onLeave={session.leave} />
      {status === 'reconnecting' && <p className="panel mt-4 mb-0 p-3 text-center font-bold" role="status">{t('reconnecting')}</p>}
      <GameView view={view} roomId={roomId} actions={session} />
    </Screen>
  );
}
