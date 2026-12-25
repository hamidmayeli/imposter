import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useSearchParams } from 'react-router-dom';
import Home from './pages/Home';
import ImposterNewGame from './pages/imposter/NewGame';
import ImposterPlay from './pages/imposter/Play';
import HowToPlay from './pages/HowToPlay';
import { LanguageProvider } from './i18n/LanguageContext';
import { ThemeProvider } from './theme/ThemeContext';
import ConnectNewGame from './pages/connect/NewGame';
import ConnectPlay from './pages/connect/Play';

// Only needed when playing on several phones
const Host = lazy(() => import('./pages/multiplayer/Host'));
const Join = lazy(() => import('./pages/multiplayer/Join'));

/** The QR code leads to the home page with `?join=`, as static hosting may not know any other path. */
function Landing() {
  const [params] = useSearchParams();
  const roomId = params.get('join');
  return roomId ? <Suspense><Join key={roomId} roomId={roomId} /></Suspense> : <Home />;
}

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <Router>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/imposter" element={<ImposterNewGame />} />
            <Route path="/imposter/play" element={<ImposterPlay />} />
            <Route path="/imposter/host" element={<Suspense><Host game="imposter" /></Suspense>} />
            <Route path="/connect" element={<ConnectNewGame />} />
            <Route path="/connect/play" element={<ConnectPlay />} />
            <Route path="/connect/host" element={<Suspense><Host game="connect" /></Suspense>} />
            <Route path="/how-to-play/:game" element={<HowToPlay />} />
          </Routes>
        </Router>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
