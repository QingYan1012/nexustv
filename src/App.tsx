import { lazy, Suspense, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppShell } from './components/AppShell';
import { AppLockOverlay, CommandPalette, MiniPlayer } from './components/Overlays';
import { DashboardPage, OfficialLivePage, SettingsPage, VodPage } from './pages/PortalViews';
import { useAppStore } from './store/useAppStore';
import { moveSpatialFocus } from './utils/dpadNav';

const LiveTvPage = lazy(() => import('./pages/LiveTvPage').then((m) => ({ default: m.LiveTvPage })));
const GuidePage = lazy(() => import('./pages/GuidePage').then((m) => ({ default: m.GuidePage })));
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })));
const PlayerOverlay = lazy(() => import('./components/PlayerOverlay').then((m) => ({ default: m.PlayerOverlay })));

export function App() {
  const {
    activeTab, theme, tvMode, isFullscreenPlayer, commandPaletteOpen, activeRoute, playerSettings,
    hydrateLargeData, detectNetworkRegion, runHealthProbe, runDueSilentRefreshes,
    getMergedChannels, playChannel, setFullscreenPlayer, updatePlayerSettings,
  } = useAppStore(
    useShallow((s) => ({
      activeTab: s.activeTab, theme: s.theme, tvMode: s.tvMode,
      isFullscreenPlayer: s.isFullscreenPlayer, commandPaletteOpen: s.commandPaletteOpen,
      activeRoute: s.activeRoute, playerSettings: s.playerSettings,
      hydrateLargeData: s.hydrateLargeData, detectNetworkRegion: s.detectNetworkRegion,
      runHealthProbe: s.runHealthProbe, runDueSilentRefreshes: s.runDueSilentRefreshes,
      getMergedChannels: s.getMergedChannels, playChannel: s.playChannel,
      setFullscreenPlayer: s.setFullscreenPlayer, updatePlayerSettings: s.updatePlayerSettings,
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
    const onKey = (e: KeyboardEvent) => {
      if (commandPaletteOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key >= '1' && e.key <= '9') {
        const target = getMergedChannels()[Number(e.key) - 1];
        if (target) { e.preventDefault(); playChannel(target); }
        return;
      }
      if (e.key.toLowerCase() === 'm' && activeRoute) {
        e.preventDefault();
        updatePlayerSettings({ muted: !playerSettings.muted });
        return;
      }
      if (e.key.toLowerCase() === 'f' && activeRoute) {
        e.preventDefault();
        setFullscreenPlayer(!isFullscreenPlayer);
        return;
      }
      if (tvMode && !isFullscreenPlayer && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        moveSpatialFocus(e.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tvMode, isFullscreenPlayer, commandPaletteOpen, activeRoute, playerSettings.muted, getMergedChannels, playChannel, setFullscreenPlayer, updatePlayerSettings]);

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
      <MiniPlayer />
      <Suspense fallback={null}>
        <PlayerOverlay />
      </Suspense>
      <AppLockOverlay />
    </>
  );
}

export default App;
