import { lazy, Suspense, useEffect, useRef, useState } from 'react';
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
    activeTab, theme, tvMode, isFullscreenPlayer, officialFullscreen, commandPaletteOpen, activeRoute, playerSettings,
    hydrateLargeData, detectNetworkRegion, runHealthProbe, runDueSilentRefreshes,
    getMergedChannels, playChannel, setActiveTab, setCommandPaletteOpen, setFullscreenPlayer, setOfficialFullscreen, updatePlayerSettings,
  } = useAppStore(
    useShallow((s) => ({
      activeTab: s.activeTab, theme: s.theme, tvMode: s.tvMode,
      isFullscreenPlayer: s.isFullscreenPlayer, officialFullscreen: s.officialFullscreen, commandPaletteOpen: s.commandPaletteOpen,
      activeRoute: s.activeRoute, playerSettings: s.playerSettings,
      hydrateLargeData: s.hydrateLargeData, detectNetworkRegion: s.detectNetworkRegion,
      runHealthProbe: s.runHealthProbe, runDueSilentRefreshes: s.runDueSilentRefreshes,
      getMergedChannels: s.getMergedChannels, playChannel: s.playChannel,
      setActiveTab: s.setActiveTab, setCommandPaletteOpen: s.setCommandPaletteOpen,
      setFullscreenPlayer: s.setFullscreenPlayer, setOfficialFullscreen: s.setOfficialFullscreen, updatePlayerSettings: s.updatePlayerSettings,
    })),
  );

  const [numBuffer, setNumBuffer] = useState('');
  const numTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timers: number[] = [];
    void Promise.all([hydrateLargeData(), detectNetworkRegion()]).then(() => {
      timers.push(window.setTimeout(() => void runDueSilentRefreshes(), 300));
      timers.push(window.setTimeout(() => void runHealthProbe(60), 2500));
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
    const win = window as Window & { __nexusBack?: () => boolean };
    win.__nexusBack = () => {
      if (commandPaletteOpen) { setCommandPaletteOpen(false); return true; }
      if (isFullscreenPlayer) { setFullscreenPlayer(false); return true; }
      if (officialFullscreen) { setOfficialFullscreen(false); return true; }
      if (activeTab !== 'live') { setActiveTab('live'); return true; }
      return false;
    };
    return () => { delete win.__nexusBack; };
  }, [commandPaletteOpen, isFullscreenPlayer, officialFullscreen, activeTab, setCommandPaletteOpen, setFullscreenPlayer, setOfficialFullscreen, setActiveTab]);

  useEffect(() => {
    const commitNumericChannel = (buf: string) => {
      const chNum = Number(buf);
      const list = getMergedChannels();
      const target = chNum >= 1 ? (list[chNum - 1] ?? list.find((m) => m.primary.channelNumber === chNum)) : undefined;
      setNumBuffer('');
      if (target) playChannel(target);
    };

    const onKey = (e: KeyboardEvent) => {
      if (commandPaletteOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape' && officialFullscreen) { e.preventDefault(); setOfficialFullscreen(false); return; }
      if (e.key >= '0' && e.key <= '9') {
        if (!numBuffer && e.key === '0') return;
        e.preventDefault();
        const nextBuf = (numBuffer + e.key).slice(0, 4);
        setNumBuffer(nextBuf);
        if (numTimerRef.current) window.clearTimeout(numTimerRef.current);
        numTimerRef.current = window.setTimeout(() => commitNumericChannel(nextBuf), 900);
        return;
      }
      if (e.key === 'Enter' && numBuffer) {
        e.preventDefault();
        if (numTimerRef.current) window.clearTimeout(numTimerRef.current);
        commitNumericChannel(numBuffer);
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
  }, [tvMode, isFullscreenPlayer, officialFullscreen, commandPaletteOpen, activeRoute, playerSettings.muted, numBuffer, getMergedChannels, playChannel, setFullscreenPlayer, setOfficialFullscreen, updatePlayerSettings]);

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
      {numBuffer && (
        <div className="pointer-events-none fixed top-16 right-6 z-[90] rounded-2xl border border-blue-400/40 bg-[#0B0D12]/92 px-5 py-3 text-2xl font-extrabold tracking-widest text-blue-400 tabular-nums shadow-2xl backdrop-blur-xl">
          CH {numBuffer}
        </div>
      )}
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
