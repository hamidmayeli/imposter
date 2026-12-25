import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useT } from '../i18n/texts';
import { useNum } from '../i18n/format';
import { useLanguage } from '../i18n/useLanguage';
import { themes, useTheme } from '../theme/useTheme';
import { CODE_LENGTH, parseRoomCode } from '../multiplayer/roomCode';
import { Screen } from '../components/ui';
import { BubbleIcon, MaskIcon } from '../components/icons';

export default function Home() {
  const t = useT();
  const num = useNum();
  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const isCase = theme === 'case';

  const games = [
    { path: 'imposter', id: 'Imposter', name: t('imposterGame'), description: t('imposterDescription'), color: 'accent', Icon: MaskIcon },
    { path: 'connect', id: 'Connect', name: t('connectGame'), description: t('connectDescription'), color: 'sky', Icon: BubbleIcon },
  ];

  return (
    <Screen wide>
      <div className="flex items-center justify-between gap-3">
        <span className="tag">{isCase && t('topSecret')}</span>
        <div className="flex gap-2" role="group" aria-label={t('language')}>
          {(['en', 'fa'] as const).map(lang => (
            <button key={lang} type="button" lang={lang} aria-pressed={language === lang}
              className={`btn ${language === lang ? 'btn-alt' : ''}`} onClick={() => setLanguage(lang)}>
              {lang === 'en' ? 'EN' : 'فا'}
            </button>
          ))}
        </div>
      </div>

      <h1 className={`heading mt-8 ${isCase ? 'text-5xl' : 'text-6xl'}`}>
        {t(isCase ? 'caseHeadline' : 'popHeadline')}
      </h1>
      {isCase && <p className="mt-2 text-(--mute)">{t('caseSubline')}</p>}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {games.map(({ path, id, name, description, color, Icon }, index) => (
          <section key={id} className="panel flex flex-col gap-3 p-5" data-color={color}>
            {isCase && <span className="tag">{t('fileNo')} {num(index + 1, 2)}</span>}
            <div className="flex items-center justify-between gap-3">
              <h2 className="heading text-3xl">{name}</h2>
              {!isCase && <Icon />}
            </div>
            <p className="m-0 flex-1">{description}</p>
            <div className="flex gap-3">
              <Link to={`/${path}`} className="btn btn-primary flex-1">{t('newGame')}</Link>
              <Link to={`/how-to-play/${id}`} className="btn" aria-label={t('howToPlay')}>
                {isCase ? t('howToPlay') : language === 'fa' ? '؟' : '?'}
              </Link>
            </div>
          </section>
        ))}
      </div>

      <JoinForm />

      <div className="mt-auto pt-10">
        <span className="tag mb-3 block text-center">{t('look')}</span>
        <div className="flex justify-center gap-3" role="group" aria-label={t('look')}>
          {themes.map(name => (
            <button key={name} type="button" aria-pressed={theme === name}
              className={`btn ${theme === name ? 'btn-alt' : ''}`} onClick={() => setTheme(name)}>
              {t(name === 'case' ? 'themeCase' : 'themePop')}
            </button>
          ))}
        </div>
      </div>
    </Screen>
  );
}

/** For joining someone's room without scanning its QR code. */
function JoinForm() {
  const t = useT();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (code.length === CODE_LENGTH) void navigate(`/?join=${code}`);
  };
  return (
    <form className="mx-auto mt-8 w-full max-w-md" onSubmit={submit}>
      <label className="tag mb-2 block" htmlFor="room-code">{t('haveCode')}</label>
      <div className="flex gap-3">
        <input id="room-code" className="panel heading min-w-0 flex-1 px-4 text-2xl tracking-widest" dir="ltr"
          inputMode="numeric" autoComplete="off" value={code} onChange={event => setCode(parseRoomCode(event.target.value))} />
        <button type="submit" className="btn btn-primary" disabled={code.length !== CODE_LENGTH}>{t('join')}</button>
      </div>
    </form>
  );
}
