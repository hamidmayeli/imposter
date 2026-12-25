import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { unlockAudio } from '../../components/sounds';
import { useWakeLock } from '../../components/useWakeLock';
import { LeaveDialog, Screen, SettingsDialog, Stepper, TopBar } from '../../components/ui';
import { getWords } from '../../game/words';
import { useNum } from '../../i18n/format';
import { useT } from '../../i18n/texts';
import { createHostSession, type HostSession, type SavedRoom } from '../../multiplayer/hostSession';
import type { View } from '../../multiplayer/protocol';
import { openHost } from '../../multiplayer/transport';
import { useStore } from '../../storage';
import GameView from './GameView';
import { loadRoom, saveRoom } from './savedRoom';
import TeamPicker from './TeamPicker';
import { NameForm, PlayerList, RoomCode } from './parts';

type Game = 'imposter' | 'connect';

export default function Host({ game }: { game: Game }) {
  const t = useT();
  const { state, key: visit } = useLocation();
  const { wordGroups } = useStore();
  const [session, setSession] = useState<HostSession | null>(null);
  const [saved] = useState(() => loadRoom(visit)); // only there after a reload

  const start = useCallback((room: SavedRoom | string) => {
    const shared = { open: openHost, save: (next: SavedRoom | null) => saveRoom(visit, next) };
    if (typeof room !== 'string') return setSession(createHostSession({ saved: room, ...shared }));
    const { duration = 10, teams = 2, turnDuration = 60, turnGap = 10, categories = [] } = state || {};
    setSession(createHostSession({
      game,
      settings: game === 'imposter' ? { duration } : { teams, turnDuration, turnGap },
      pool: getWords(categories, wordGroups),
      hostName: room,
      ...shared,
    }));
  }, [game, state, visit, wordGroups]);

  // Go on where the page was before the reload; the delay is for StrictMode, which mounts twice
  useEffect(() => {
    if (!saved || session) return;
    const id = setTimeout(() => start(saved));
    return () => clearTimeout(id);
  }, [saved, session, start]);

  // Closes the room when leaving the page, or when another one is opened. A reload doesn't get here.
  useEffect(() => (session ? () => session.end() : undefined), [session]);

  if (session) return <Room session={session} onRetry={hostName => start(saved ?? hostName)} />;
  if (saved) return <Connecting />;
  return (
    <Screen>
      <TopBar><span className="tag">{t(game === 'imposter' ? 'imposterGame' : 'connectGame')}</span></TopBar>
      <NameForm button={t('openRoom')} onSubmit={hostName => { unlockAudio(); start(hostName); }} />
    </Screen>
  );
}

function Connecting() {
  const t = useT();
  return (
    <Screen>
      <TopBar />
      <p className="mt-8 text-center" role="status">{t('connecting')}</p>
    </Screen>
  );
}

function Room({ session, onRetry }: { session: HostSession; onRetry: (hostName: string) => void }) {
  const t = useT();
  const num = useNum();
  const { status, roomId, view } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [showSettings, setShowSettings] = useState(false);
  const [askingBack, setAskingBack] = useState(false);
  const leaving = useRef(false);
  useWakeLock(roomId !== null);

  // After a reload, the timer can't make sounds until the first tap
  useEffect(() => {
    window.addEventListener('click', unlockAudio, { once: true });
    return () => window.removeEventListener('click', unlockAudio);
  }, []);

  // Going back would end the game for everyone
  useEffect(() => {
    if (!roomId) return;
    // It can't be stopped, so it first only leads from an extra history entry to the same page.
    // The extra entry is still there after a reload.
    const guard = () => window.history.pushState({ ...window.history.state, hostGuard: true }, '');
    const askBeforeBack = () => {
      if (leaving.current) return;
      guard();
      setAskingBack(true);
    };
    if (!window.history.state?.hostGuard) guard();
    window.addEventListener('popstate', askBeforeBack);
    // a reload is harmless, but pulling the page down by accident is still a nuisance
    document.documentElement.style.overscrollBehaviorY = 'none';
    return () => {
      window.removeEventListener('popstate', askBeforeBack);
      document.documentElement.style.overscrollBehaviorY = '';
    };
  }, [roomId]);

  const goBack = () => {
    leaving.current = true;
    window.history.go(-2); // past the extra entry as well
  };

  if (!roomId) {
    if (status === 'opening') return <Connecting />;
    return (
      <Screen>
        <TopBar />
        <p className="panel mt-8 p-6" role="alert">{t(status === 'unsupported' ? 'netUnsupported' : 'netService')}</p>
        <button type="button" className="btn btn-accent btn-lg" onClick={() => onRetry(view.players[0].name)}>
          {t('tryAgain')}
        </button>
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
