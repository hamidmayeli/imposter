import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useT } from '../../i18n/texts';
import { useTheme } from '../../theme/useTheme';
import { CategoryPicker, ModePicker, Screen, type PlayMode, Stepper, TopBar } from '../../components/ui';

export default function ConnectNewGame() {
  const t = useT();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const [mode, setMode] = useState<PlayMode>('one');
  const [teams, setTeams] = useState(2);
  const [turnDuration, setTurnDuration] = useState(60); // seconds
  const [turnGap, setTurnGap] = useState(10); // seconds
  const [categories, setCategories] = useState<string[]>([]);

  return (
    <Screen>
      <TopBar><span className="tag">{t('connectGame')}</span></TopBar>
      <h1 className="heading mt-6 mb-2 text-4xl">{t(theme === 'case' ? 'missionBrief' : 'setItUp')}</h1>

      <ModePicker value={mode} onChange={setMode} />
      <Stepper label={t('teams')} value={teams} min={2} max={12} onChange={setTeams} />
      <Stepper label={t('turnDuration')} value={turnDuration} min={10} max={600} step={5} onChange={setTurnDuration} />
      <Stepper label={t('turnGap')} value={turnGap} min={0} max={120} step={5} onChange={setTurnGap} />
      <CategoryPicker selected={categories} onChange={setCategories} />

      <div className="sticky bottom-0 mt-auto bg-(--bg) pt-6 pb-2">
        <button type="button" className="btn btn-accent btn-lg w-full"
          onClick={() => navigate(mode === 'one' ? '/connect/play' : '/connect/host', { state: { teams, turnDuration, turnGap, categories } })}>
          {t('start')}
        </button>
      </div>
    </Screen>
  );
}
