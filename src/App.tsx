import React, { useCallback, useEffect, useState } from 'react';
import { HostPage } from './pages/HostPage';
import { LandingPage } from './pages/LandingPage';
import { PlayPage } from './pages/PlayPage';

function parseLocation() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code')?.toUpperCase().replace(/[^A-Z]/g, '') || null;
  return { path, code };
}

export const App: React.FC = () => {
  const [loc, setLoc] = useState(parseLocation);

  useEffect(() => {
    const onPop = () => setLoc(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    setLoc(parseLocation());
  }, []);

  if (loc.path === '/host') {
    return <HostPage initialRoomCode={loc.code} onNavigate={navigate} />;
  }

  if (loc.path === '/play') {
    return <PlayPage initialRoomCode={loc.code} onNavigate={navigate} />;
  }

  return <LandingPage onNavigate={navigate} />;
};
