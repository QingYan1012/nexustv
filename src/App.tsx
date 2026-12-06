import { lazy, Suspense, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppLockOverlay } from './components/AppLockOverlay';
import { AppShell } from './components/AppShell';
import { CommandPalette } from './components/CommandPalette';
import { useAppStore } from './store/useAppStore';
import { moveSpatialFocus } from './utils/dpadNav';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const LiveTvPage = lazy(() => import('./pages/LiveTvPage').then((m) => ({ default: m.LiveTvPage })));
const GuidePage = lazy(() => import('./pages/GuidePage').then((m) => ({ default: m.GuidePage })));
const VodPage = lazy(() => import('./pages/VodPage').then((m) => ({ default: m.VodPage })));
const OfficialLivePage = lazy(() => import('./pages/OfficialLivePage').then((m) => ({ default: m.OfficialLivePage })));
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const MiniPlayer = lazy(() => import('./components/MiniPlayer').then((m) => ({ default: m.MiniPlayer })));
const PlayerOverlay = lazy(() => import('./components/PlayerOverlay').then((m) => ({ default: m.PlayerOverlay })));

export function App() {
  const { activeTab, theme, tvMode, isFullscreenPlayer, commandPaletteOpen, hydrateLargeData, detectNetworkRegion, runHealthProbe, runDueSilentRefreshes } =
    useAppStore(
      useShallow((s) => ({
        activeTab: s.activeTab, theme: s.theme, tvMode: s.tvMode,
        isFullscreenPlayer: s.isFullscreenPlayer, commandPaletteOpen: s.commandPaletteOpen,
        hydrateLargeData: s.hydrateLargeData, detectNetworkRegion: s.detectNetworkRegion,
        runHealthProbe: s.runHealthProbe, runDueSilentRefreshes: s.runDueSilentRefreshes,
      })),
    );

  useEffect(() => {
    const timers: number[] = [];
    void Promise.all([hydrateLargeData(), detectNetworkRegion()]).then(() => {
      timers.push(window.setTimeout(() => void runHealthProbe(60), 600));
      timers.push(window.setTimeout(() => void runDueSilentRefreshes(), 8000));
    });
    const silentTimer = window.setInterval(() => void runDueSilentRefreshes(), 5 * 60_000);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(silentTimer);
    };
  }, [hydrateLargeData, detectNetworkRegion, runHealthProbe, runDueSilentRefreshes]);

  useEffect(() => {
    const root = document.documentElement;
    const isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', isDark);
    root.classList.toggle('tv-mode', tvMode);
  }, [theme, tvMode]);

  useEffect(() => {
    if (!tvMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (isFullscreenPlayer || commandPaletteOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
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
        <Suspense fallback={<div className="py-16 text-center text-xs text-[var(--text-muted)]">加载中...</div>}>
          {activeTab === 'home' && <DashboardPage />}
          {activeTab === 'live' && <LiveTvPage />}
          {activeTab === 'guide' && <GuidePage />}
          {activeTab === 'vod' && <VodPage />}
          {activeTab === 'official' && <OfficialLivePage />}
          {activeTab === 'sources' && <SourcesPage />}
          {activeTab === 'settings' && <SettingsPage />}
        </Suspense>
      </AppShell>
      <CommandPalette />
      <Suspense fallback={null}>
        <MiniPlayer />
        <PlayerOverlay />
      </Suspense>
      <AppLockOverlay />
    </>
  );
}

export default App;
