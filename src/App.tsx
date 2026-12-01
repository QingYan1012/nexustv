import { useEffect } from 'react';
import { AppLockOverlay } from './components/AppLockOverlay';
import { AppShell } from './components/AppShell';
import { CommandPalette } from './components/CommandPalette';
import { MiniPlayer } from './components/MiniPlayer';
import { PlayerOverlay } from './components/PlayerOverlay';
import { DashboardPage } from './pages/DashboardPage';
import { GuidePage } from './pages/GuidePage';
import { LiveTvPage } from './pages/LiveTvPage';
import { OfficialLivePage } from './pages/OfficialLivePage';
import { SettingsPage } from './pages/SettingsPage';
import { SourcesPage } from './pages/SourcesPage';
import { VodPage } from './pages/VodPage';
import { useAppStore } from './store/useAppStore';
import { moveSpatialFocus } from './utils/dpadNav';

export function App() {
  const activeTab = useAppStore((s) => s.activeTab);
  const theme = useAppStore((s) => s.theme);
  const tvMode = useAppStore((s) => s.tvMode);
  const isFullscreenPlayer = useAppStore((s) => s.isFullscreenPlayer);
  const commandPaletteOpen = useAppStore((s) => s.commandPaletteOpen);
  const hydrateLargeData = useAppStore((s) => s.hydrateLargeData);
  const detectNetworkRegion = useAppStore((s) => s.detectNetworkRegion);
  const runHealthProbe = useAppStore((s) => s.runHealthProbe);
  const runDueSilentRefreshes = useAppStore((s) => s.runDueSilentRefreshes);

  useEffect(() => {
    void Promise.all([hydrateLargeData(), detectNetworkRegion()]).then(() => {
      window.setTimeout(() => {
        void runHealthProbe(60);
      }, 600);
      window.setTimeout(() => {
        void runDueSilentRefreshes();
      }, 8000);
    });
    const silentTimer = window.setInterval(() => {
      void runDueSilentRefreshes();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(silentTimer);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
    root.classList.toggle('tv-mode', tvMode);
  }, [theme, tvMode]);

  useEffect(() => {
    if (!tvMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (isFullscreenPlayer || commandPaletteOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        moveSpatialFocus(e.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tvMode, isFullscreenPlayer, commandPaletteOpen]);

  return (
    <>
      <AppShell>
        {activeTab === 'home' && <DashboardPage />}
        {activeTab === 'live' && <LiveTvPage />}
        {activeTab === 'guide' && <GuidePage />}
        {activeTab === 'vod' && <VodPage />}
        {activeTab === 'official' && <OfficialLivePage />}
        {activeTab === 'sources' && <SourcesPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </AppShell>
      <CommandPalette />
      <MiniPlayer />
      <PlayerOverlay />
      <AppLockOverlay />
    </>
  );
}

export default App;
