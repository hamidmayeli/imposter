import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import ImposterNewGame from './pages/imposter/NewGame';
import ImposterPlay from './pages/imposter/Play';
import HowToPlay from './pages/HowToPlay';
import { LanguageProvider } from './i18n/LanguageContext';
import { ThemeProvider } from './theme/ThemeContext';
import ConnectNewGame from './pages/connect/NewGame';
import ConnectPlay from './pages/connect/Play';

// Temporary connection test
const NetTest = lazy(() => import('./pages/NetTest'));

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <Router>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/imposter" element={<ImposterNewGame />} />
            <Route path="/imposter/play" element={<ImposterPlay />} />
            <Route path="/connect" element={<ConnectNewGame />} />
            <Route path="/connect/play" element={<ConnectPlay />} />
            <Route path="/how-to-play/:game" element={<HowToPlay />} />
            <Route path="/net-test" element={<Suspense><NetTest /></Suspense>} />
          </Routes>
        </Router>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
