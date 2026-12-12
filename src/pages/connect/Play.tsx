import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import RoundTimer from '../../components/RoundTimer';
import { useStore } from '../../storage';
import { drawWord, getWords } from '../../game/words';
import { unlockAudio } from '../../components/sounds';
import { useT } from '../../i18n/texts';
import { useNum } from '../../i18n/format';
import { Screen, SettingsDialog, Stepper, TopBar } from '../../components/ui';

const nextTeamIndex = (current: number, total: number) => (current < total ? current + 1 : 1);

export default function ConnectPlay() {
  const location = useLocation();
  const { teams: initialTeams = 2, turnDuration: initialTurnDuration = 60, turnGap: initialTurnGap = 10, categories = [] } = location.state || {};
  const { wordGroups } = useStore();
  const allWords = getWords(categories, wordGroups);
  const t = useT();
  const num = useNum();

  const [teams, setTeams] = useState<number>(initialTeams);
  const [turnDuration, setTurnDuration] = useState<number>(initialTurnDuration);
  const [turnGap, setTurnGap] = useState<number>(initialTurnGap);
  const [draw, setDraw] = useState(() => drawWord(allWords, []));
  const [round, setRound] = useState(1);
  const [activeTeam, setActiveTeam] = useState(1); // 1-based team index
  const [turnActive, setTurnActive] = useState(false); // whether timer is counting for a team
  const [paused, setPaused] = useState(false);
  const [seed, setSeed] = useState(0); // to reset timer when starting a new turn
  const [showWord, setShowWord] = useState(true); // initially reveal word
  const [inGap, setInGap] = useState(false);
  const [gapSecondsLeft, setGapSecondsLeft] = useState<number>(initialTurnGap);
  const [showSettings, setShowSettings] = useState(false);

  const startTeamTurn = (teamIndex: number) => {
    setActiveTeam(teamIndex);
    setTurnActive(true);
    setPaused(false);
    setSeed(s => s + 1); // reset timer
  };

  // Count down the gap, then hand over to the next team
  useEffect(() => {
    if (!inGap) return;
    const id = setTimeout(() => {
      if (gapSecondsLeft > 1) {
        setGapSecondsLeft(gapSecondsLeft - 1);
      } else {
        setInGap(false);
        startTeamTurn(nextTeamIndex(activeTeam, teams));
      }
    }, 1000);
    return () => clearTimeout(id);
  }, [inGap, gapSecondsLeft, activeTeam, teams]);

  const endTeamTurn = () => {
    setTurnActive(false);
    if (turnGap > 0) {
      setInGap(true);
      setGapSecondsLeft(turnGap);
    } else {
      startTeamTurn(nextTeamIndex(activeTeam, teams));
    }
  };

  const handleStartRound = () => {
    unlockAudio();
    // Hide word; auto-start first team immediately
    setShowWord(false);
    startTeamTurn(1);
  };

  // New word, shown to the team leaders before the turns start again
  const handleNextRound = () => {
    setRound(r => r + 1);
    setDraw(drawWord(allWords, draw.usedWords));
    setShowWord(true);
    setTurnActive(false);
    setInGap(false);
  };

  const closeSettings = () => {
    setShowSettings(false);
    // the team whose turn it is may have been removed
    if (turnActive && activeTeam > teams) startTeamTurn(1);
  };

  return (
    <Screen tone={turnActive || inGap ? 'timer' : 'reveal'}>
      <TopBar>
        <button type="button" className="btn" onClick={() => setShowSettings(true)}>{t('settings')}</button>
      </TopBar>

      <p className="tag mt-6 mb-1 text-center">{t('connectGame')}</p>
      <h1 className="heading mb-6 text-center text-4xl">{t('round')} {num(round)}</h1>

      {showWord && (
        <div className="panel heading p-8 text-center text-4xl wrap-anywhere" data-color="sun">{draw.word}</div>
      )}

      {!turnActive && !inGap && !showWord && <p className="text-center">{t('readyForTeam1')}</p>}

      {turnActive && (
        <>
          <h2 className="heading mt-0 mb-4 text-center text-2xl">{t('team')} {num(activeTeam)}</h2>
          <div className="timer-face">
            <RoundTimer key={`${seed}-${turnDuration}`} durationMinutes={turnDuration / 60} paused={paused} onExpire={endTeamTurn} />
          </div>
          <div className="mt-6 flex gap-4">
            <button type="button" className="btn btn-alt btn-lg flex-1" onClick={() => setPaused(p => !p)}>
              {t(paused ? 'resume' : 'pause')}
            </button>
            <button type="button" className="btn btn-danger btn-lg flex-1" onClick={endTeamTurn}>{t('skip')}</button>
          </div>
        </>
      )}

      {inGap && (
        <div className="panel p-6 text-center" role="status">
          <p className="heading m-0 text-2xl">
            {t('nextTeamIn')} {num(gapSecondsLeft)} {t('secondsSuffix')}
          </p>
          <p className="mb-0">{t('team')} {num(nextTeamIndex(activeTeam, teams))} {t('prepares')}</p>
        </div>
      )}

      <div className="mt-auto flex flex-col gap-4 pt-8">
        {showWord && (
          <button type="button" className="btn btn-accent btn-lg" onClick={handleStartRound}>{t('startRound')}</button>
        )}
        <button type="button" className="btn btn-lg" onClick={handleNextRound}>{t('nextRound')}</button>
      </div>

      <p className="mb-0 pt-6 text-center text-sm">
        {t('wordPoolUsed')}: <bdi dir="ltr">{num(draw.usedWords.length)} / {num(allWords.length)}</bdi>
      </p>

      {showSettings && (
        <SettingsDialog usedCount={draw.usedWords.length} onClose={closeSettings}>
          <Stepper label={t('teams')} value={teams} min={2} max={12} onChange={setTeams} />
          <Stepper label={t('turnDuration')} value={turnDuration} min={10} max={600} step={5} onChange={setTurnDuration} />
          <Stepper label={t('turnGap')} value={turnGap} min={0} max={120} step={5} onChange={setTurnGap} />
        </SettingsDialog>
      )}
    </Screen>
  );
}
