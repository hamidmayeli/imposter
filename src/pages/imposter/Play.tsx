

import { useState } from 'react';
import RoundTimer from '../../components/RoundTimer';
import { useLocation } from 'react-router-dom';
import { useStore } from '../../storage';
import { drawWord, getWords } from '../../game/words';
import { unlockAudio } from '../../components/sounds';
import { useT } from '../../i18n/texts';
import { useNum } from '../../i18n/format';
import { useTheme } from '../../theme/useTheme';
import { Screen, SettingsDialog, Stepper, TopBar } from '../../components/ui';
import { MaskIcon } from '../../components/icons';

function deal(pool: string[], usedWords: string[], players: number) {
  return { ...drawWord(pool, usedWords), spy: Math.floor(Math.random() * players) + 1 };
}

function Play() {
  const location = useLocation();
  const { players: initialPlayers = 4, duration = 10, categories = [] } = location.state || {};
  const { wordGroups } = useStore();

  const allWords = getWords(categories, wordGroups);
  const t = useT();
  const num = useNum();
  const { theme } = useTheme();
  const [players, setPlayers] = useState<number>(initialPlayers);
  const [round, setRound] = useState(() => deal(allWords, [], initialPlayers));
  const [playerIndex, setPlayerIndex] = useState<number>(0);
  const [showCard, setShowCard] = useState<boolean>(false);
  const [showTimer, setShowTimer] = useState<boolean>(false);
  const [roundSeed, setRoundSeed] = useState(0); // forces timer reset when round restarts
  const [paused, setPaused] = useState(false);
  const [spyRevealed, setSpyRevealed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [playersAtOpen, setPlayersAtOpen] = useState(initialPlayers);

  // Pick a new word and spy for each round
  const startRound = () => {
    setRound(deal(allWords, round.usedWords, players));
    setPlayerIndex(0);
    setShowCard(false);
    setShowTimer(false);
    setPaused(false);
    setSpyRevealed(false);
    setRoundSeed(s => s + 1); // trigger timer reset
  };

  // Card click handler
  const handleCardClick = () => {
    unlockAudio();
    if (!showCard) {
      setShowCard(true);
    } else if (playerIndex < players - 1) {
      setPlayerIndex(i => i + 1);
      setShowCard(false);
    } else {
      setShowTimer(true);
    }
  };

  const isSpy = playerIndex + 1 === round.spy;

  // A new player count during the reveal needs a fresh deal: the spy could be a player who no longer exists.
  // After the reveal, it simply applies from the next round.
  const needsRedeal = !showTimer && players !== playersAtOpen;

  const openSettings = () => {
    setPlayersAtOpen(players);
    setShowSettings(true);
  };

  const closeSettings = () => {
    setShowSettings(false);
    if (needsRedeal) startRound();
  };

  return (
    <Screen tone={showTimer ? 'timer' : 'reveal'}>
      <TopBar>
        <button type="button" className="btn" onClick={openSettings}>{t('settings')}</button>
      </TopBar>

      {!showTimer ? (
        <>
          <p className="tag mt-6 mb-1 text-center">{t('player')} {num(playerIndex + 1)} {t('of')} {num(players)}</p>
          <h1 className="heading mb-6 text-center text-4xl">{t('player')} {num(playerIndex + 1)}</h1>

          <button type="button" className="reveal-card panel" onClick={handleCardClick} aria-live="polite">
            {!showCard ? (
              <>
                {theme === 'case' ? <span className="stamp">{t('classified')}</span> : <MaskIcon />}
                <span className="heading text-2xl">{t('tapToReveal')}</span>
              </>
            ) : (
              // Word and spy cards look alike, so neighbours can't tell them apart at a glance
              <>
                <span className="tag">{t(isSpy ? 'yourRole' : 'secretWordIs')}</span>
                <span className="heading text-5xl">{isSpy ? t('spyText') : round.word}</span>
              </>
            )}
          </button>

          <p className="mt-6 text-center">{showCard && t('tapToContinue')}</p>
        </>
      ) : (
        <>
          <h1 className="heading mt-8 mb-6 text-center text-4xl">{t('discussion')}</h1>
          <div className="timer-face">
            <RoundTimer key={roundSeed} durationMinutes={duration} paused={paused} />
          </div>

          {spyRevealed && (
            <p className="panel heading mt-6 mb-0 p-4 text-center text-2xl" role="status">
              {t('spyWasPlayer')} {num(round.spy)}
            </p>
          )}

          <div className="mt-auto flex flex-col gap-4 pt-8">
            <button type="button" className="btn btn-alt btn-lg" onClick={() => setPaused(p => !p)}>
              {t(paused ? 'resume' : 'pause')}
            </button>
            <button type="button" className="btn btn-danger btn-lg" onClick={() => setSpyRevealed(true)}>
              {t('revealSpy')}
            </button>
            <button type="button" className="btn btn-lg" onClick={startRound}>{t('nextRound')}</button>
          </div>
        </>
      )}

      <p className={`mb-0 pt-6 text-center text-sm ${showTimer ? '' : 'mt-auto'}`}>
        {t('wordsUsed')}: <bdi dir="ltr">{num(round.usedWords.length)} / {num(allWords.length)}</bdi>
      </p>

      {showSettings && (
        <SettingsDialog usedCount={round.usedWords.length} onClose={closeSettings}>
          <Stepper label={t('players')} value={players} min={3} max={200} onChange={setPlayers} />
          {needsRedeal && <p className="mb-0 font-bold" role="status">{t('willRedeal')}</p>}
        </SettingsDialog>
      )}
    </Screen>
  );
}

export default Play;
