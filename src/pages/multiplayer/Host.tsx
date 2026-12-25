import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { unlockAudio } from '../../components/sounds';
import { useWakeLock } from '../../components/useWakeLock';
import { LeaveDialog, Screen, SettingsDialog, Stepper, TopBar } from '../../components/ui';
import { getWords } from '../../game/words';
import { useNum } from '../../i18n/format';
import { useT } from '../../i18n/texts';
import { createHostSession, type HostSession } from '../../multiplayer/hostSession';
import type { View } from '../../multiplayer/protocol';
import { openHost } from '../../multiplayer/transport';
import { useStore } from '../../storage';
import GameView from './GameView';
import TeamPicker from './TeamPicker';
import { NameForm, PlayerList, RoomCode } from './parts';

type Game = 'imposter' | 'connect';

export default function Host({ game }: { game: Game }) {
  const t = useT();
  const { state } = useLocation();
  const { categories = [], ...chosen } = state || {};
  const { wordGroups } = useStore();
  const [session, setSession] = useState<HostSession | null>(null);

  // Closes the room when the page goes away, or when another one is opened
  useEffect(() => (session ? () => session.end() : undefined), [session]);

  const openRoom = useCallback((hostName: string) => {
    unlockAudio();
    const { duration = 10, teams = 2, turnDuration = 60, turnGap = 10 } = chosen;
    setSession(createHostSession({
      game,
      settings: game === 'imposter' ? { duration } : { teams, turnDuration, turnGap },
      pool: getWords(categories, wordGroups),
      hostName,
      open: openHost,
    }));
  }, [game, chosen, categories, wordGroups]);

  if (session) return <Room session={session} onRetry={openRoom} />;
  return (
    <Screen>
      <TopBar><span className="tag">{t(game === 'imposter' ? 'imposterGame' : 'connectGame')}</span></TopBar>
      <NameForm button={t('openRoom')} onSubmit={openRoom} />
    </Screen>
  );
}

function Room({ session, onRetry }: { session: HostSession; onRetry: (hostName: string) => void }) {
  const t = useT();
  const num = useNum();
  const { status, roomId, view } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [showSettings, setShowSettings] = useState(false);
  useWakeLock(roomId !== null);

  const [askingBack, setAskingBack] = useState(false);
  const leaving = useRef(false);

  // Reloading or going back would end the game for everyone
  useEffect(() => {
    if (!roomId) return;
    const askBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', askBeforeUnload);
    // Going back can't be stopped, so it first only leads from an extra history entry to the same page
    const guard = () => window.history.pushState(window.history.state, '');
    const askBeforeBack = () => {
      if (leaving.current) return;
      guard();
      setAskingBack(true);
    };
    guard();
    window.addEventListener('popstate', askBeforeBack);
    // no pull-to-refresh, as iOS doesn't ask before reloading
    document.documentElement.style.overscrollBehaviorY = 'none';
    return () => {
      window.removeEventListener('beforeunload', askBeforeUnload);
      window.removeEventListener('popstate', askBeforeBack);
      document.documentElement.style.overscrollBehaviorY = '';
    };
  }, [roomId]);

  const goBack = () => {
    leaving.current = true;
    window.history.go(-2); // past the extra entry as well
  };

  if (!roomId) {
    return (
      <Screen>
        <TopBar />
        {status === 'opening' ? <p className="mt-8 text-center" role="status">{t('connecting')}</p> : (
          <>
            <p className="panel mt-8 p-6" role="alert">{t(status === 'unsupported' ? 'netUnsupported' : 'netService')}</p>
            <button type="button" className="btn btn-accent btn-lg" onClick={() => onRetry(view.players[0].name)}>
              {t('tryAgain')}
            </button>
          </>
        )}
      </Screen>
    );
  }

  const inLobby = view.phase === 'lobby';
  return (
    <Screen tone={inLobby ? undefined : view.timer ? 'timer' : 'reveal'}>
      <TopBar confirmLeave={t('leaveHost')}>
        <button type="button" className="btn" onClick={() => setShowSettings(true)}>{t('settings')}</button>
      </TopBar>

      <GameView view={view} roomId={roomId} actions={session} controls={session} />

      {!inLobby && (
        <p className="mb-0 pt-6 text-center text-sm">
          {t('wordsUsed')}: <bdi dir="ltr">{num(view.wordsUsed)} / {num(view.wordsTotal)}</bdi>
        </p>
      )}

      {askingBack && <LeaveDialog question={t('leaveHost')} onLeave={goBack} onStay={() => setAskingBack(false)} />}

      {showSettings && (
        <SettingsDialog usedCount={view.wordsUsed} onClose={() => setShowSettings(false)}>
          <Settings view={view} onChange={session.setSettings} />
          {!inLobby && (
            <>
              <p className="mb-0 font-bold">{t('nextRoundSettings')}</p>
              <RoomCode roomId={roomId} />
              {view.game === 'connect' && <TeamPicker view={view} onPick={session.pickTeam} />}
              <PlayerList view={view} onRemove={session.removePlayer} />
            </>
          )}
        </SettingsDialog>
      )}
    </Screen>
  );
}

function Settings({ view, onChange }: { view: View; onChange: HostSession['setSettings'] }) {
  const t = useT();
  if (view.game === 'imposter') {
    return (
      <Stepper label={t('duration')} value={view.settings.duration} min={1} max={120}
        onChange={duration => onChange({ duration })} />
    );
  }
  const { settings } = view;
  return (
    <>
      <Stepper label={t('teams')} value={settings.teams} min={2} max={12}
        onChange={teams => onChange({ ...settings, teams })} />
      <Stepper label={t('turnDuration')} value={settings.turnDuration} min={10} max={600} step={5}
        onChange={turnDuration => onChange({ ...settings, turnDuration })} />
      <Stepper label={t('turnGap')} value={settings.turnGap} min={0} max={120} step={5}
        onChange={turnGap => onChange({ ...settings, turnGap })} />
    </>
  );
}
