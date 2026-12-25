import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useT } from '../i18n/texts';
import { useNum } from '../i18n/format';
import { useStore } from '../storage';

export function Screen({ tone, wide = false, children }: { tone?: 'reveal' | 'timer'; wide?: boolean; children: ReactNode }) {
  return (
    <main className="screen" data-tone={tone}>
      <div className={`mx-auto flex w-full flex-1 flex-col ${wide ? 'max-w-md md:max-w-3xl' : 'max-w-md'}`}>
        {children}
      </div>
    </main>
  );
}

interface TopBarProps {
  children?: ReactNode;
  confirmLeave?: string; // asked before going back
  onLeave?: () => void; // only with `confirmLeave`, once confirmed
}

export function TopBar({ children, confirmLeave, onLeave }: TopBarProps) {
  const t = useT();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const askFirst = (event: MouseEvent) => {
    if (!confirmLeave) return;
    event.preventDefault();
    setAsking(true);
  };
  const leave = () => {
    onLeave?.();
    void navigate('/');
  };
  return (
    <header className="flex items-center justify-between gap-3">
      <Link to="/" className="btn" aria-label={t('back')} onClick={askFirst}>
        <span aria-hidden="true" className="inline-block rtl:-scale-x-100">&#8592;</span>
      </Link>
      {children}
      {asking && confirmLeave && <LeaveDialog question={confirmLeave} onLeave={leave} onStay={() => setAsking(false)} />}
    </header>
  );
}

/** Escape, or Back on Android, means staying. */
export function LeaveDialog({ question, onLeave, onStay }: { question: string; onLeave: () => void; onStay: () => void }) {
  const t = useT();
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={id} onClose={onStay}>
      <h2 id={id} className="heading mb-6 text-2xl">{question}</h2>
      <div className="flex gap-4">
        <button type="button" className="btn btn-lg flex-1" onClick={() => ref.current?.close()}>{t('stay')}</button>
        <button type="button" className="btn btn-danger btn-lg flex-1" onClick={onLeave}>{t('leave')}</button>
      </div>
    </dialog>
  );
}

interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}

export function Stepper({ label, value, min, max, step = 1, onChange }: StepperProps) {
  const t = useT();
  const num = useNum();
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span className="min-w-0 font-bold">{label}</span>
      <div className="flex shrink-0 items-center gap-1" dir="ltr">
        <button type="button" className="btn" aria-label={t('less')} disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - step))}>&minus;</button>
        <output className="heading min-w-12 text-center text-3xl">{num(value)}</output>
        <button type="button" className="btn" aria-label={t('more')} disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + step))}>+</button>
      </div>
    </div>
  );
}

export type PlayMode = 'one' | 'own';

/** One phone that is passed around, or everyone's own. */
export function ModePicker({ value, onChange }: { value: PlayMode; onChange: (value: PlayMode) => void }) {
  const t = useT();
  return (
    <fieldset className="mt-4 mb-4">
      <legend className="tag mb-3">{t('playMode')}</legend>
      <div className="flex flex-wrap gap-2">
        {(['one', 'own'] as const).map(mode => (
          <button key={mode} type="button" className="chip" aria-pressed={value === mode} onClick={() => onChange(mode)}>
            {t(mode === 'one' ? 'onePhone' : 'ownPhones')}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** An empty selection means every category. */
export function CategoryPicker({ selected, onChange }: { selected: string[]; onChange: (selected: string[]) => void }) {
  const t = useT();
  const { wordGroups } = useStore();
  const toggle = (category: string) =>
    onChange(selected.includes(category) ? selected.filter(c => c !== category) : [...selected, category]);

  return (
    <fieldset className="mt-6">
      <legend className="tag mb-3">{t('categories')}</legend>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="chip" aria-pressed={selected.length === 0} onClick={() => onChange([])}>
          {t('allCategories')}
        </button>
        {wordGroups.map(({ category }) => (
          <button type="button" key={category} className="chip" aria-pressed={selected.includes(category)}
            onClick={() => toggle(category)}>
            {category}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SettingsDialog({ usedCount, onClose, children }: { usedCount: number; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const num = useNum();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={ref} className="dialog" onClose={onClose}>
      <h2 className="heading mb-4 text-2xl">{t('gameSettings')}</h2>
      {children}
      <div className="panel mt-4 mb-6 p-4 text-sm" data-color="mint">
        <p className="m-0 font-bold">{t('usedPreserved')}</p>
        <p className="m-0 mt-1">{t('usedPreservedDetail')} {num(usedCount)}</p>
      </div>
      <button type="button" className="btn btn-accent btn-lg w-full" onClick={() => ref.current?.close()}>
        {t('done')}
      </button>
    </dialog>
  );
}
