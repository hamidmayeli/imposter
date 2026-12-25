import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useT } from '../../i18n/texts';
import { useTheme } from '../../theme/useTheme';
import { CategoryPicker, ModePicker, Screen, type PlayMode, Stepper, TopBar } from '../../components/ui';

export default function NewGame() {
  const [players, setPlayers] = useState(4);
  const [duration, setDuration] = useState(10);
  const [categories, setCategories] = useState<string[]>([]);
  const [mode, setMode] = useState<PlayMode>('one');
  const navigate = useNavigate();
  const t = useT();
  const { theme } = useTheme();

  return (
    <Screen>
      <TopBar><span className="tag">{t('imposterGame')}</span></TopBar>
      <h1 className="heading mt-6 mb-2 text-4xl">{t(theme === 'case' ? 'missionBrief' : 'setItUp')}</h1>

      <ModePicker value={mode} onChange={setMode} />
      {mode === 'one' && <Stepper label={t('players')} value={players} min={3} max={200} onChange={setPlayers} />}
      <Stepper label={t('duration')} value={duration} min={1} max={120} onChange={setDuration} />
      <CategoryPicker selected={categories} onChange={setCategories} />

      <div className="sticky bottom-0 mt-auto bg-(--bg) pt-6 pb-2">
        <button type="button" className="btn btn-accent btn-lg w-full"
          onClick={() => (mode === 'one'
            ? navigate('/imposter/play', { state: { players, duration, categories } })
            : navigate('/imposter/host', { state: { duration, categories } }))}>
          {t('start')}
        </button>
      </div>
    </Screen>
  );
}
