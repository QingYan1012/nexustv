import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppShell } from './components/AppShell';
import { AppLockOverlay, CommandPalette, MiniPlayer } from './components/Overlays';
import { DashboardPage, OfficialLivePage, SettingsPage, VodPage } from './pages/PortalViews';
import { useAppStore } from './store/useAppStore';
import { moveSpatialFocus } from './utils/dpadNav';
import { getGatewayInfoUnified, pollLanPushesUnified } from './utils/tauriBridge';

const LiveTvPage = lazy(() => import('./pages/LiveTvPage').then((m) => ({ default: m.LiveTvPage })));
const GuidePage = lazy(() => import('./pages/GuidePage').then((m) => ({ default: m.GuidePage })));
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })));
const PlayerOverlay = lazy(() => import('./components/PlayerOverlay').then((m) => ({ default: m.PlayerOverlay })));

export function App() {
  const {
    activeTab, theme, tvMode, isFullscreenPlayer, officialFullscreen, commandPaletteOpen, activeRoute, playerSettings,
    hydrateLargeData, detectNetworkRegion, runHealthProbe, runDueSilentRefreshes, tickScheduledRecordings,
    getMergedChannels, playChannel, playDirectUrl, addM3uSource, setActiveTab, setCommandPaletteOpen, setFullscreenPlayer, setOfficialFullscreen, updatePlayerSettings,
  } = useAppStore(
    useShallow((s) => ({
      activeTab: s.activeTab, theme: s.theme, tvMode: s.tvMode, isFullscreenPlayer: s.isFullscreenPlayer, officialFullscreen: s.officialFullscreen,
      commandPaletteOpen: s.commandPaletteOpen, activeRoute: s.activeRoute, playerSettings: s.playerSettings, hydrateLargeData: s.hydrateLargeData,
      detectNetworkRegion: s.detectNetworkRegion, runHealthProbe: s.runHealthProbe, runDueSilentRefreshes: s.runDueSilentRefreshes,
      tickScheduledRecordings: s.tickScheduledRecordings, getMergedChannels: s.getMergedChannels, playChannel: s.playChannel,
      playDirectUrl: s.playDirectUrl, addM3uSource: s.addM3uSource, setActiveTab: s.setActiveTab, setCommandPaletteOpen: s.setCommandPaletteOpen,
      setFullscreenPlayer: s.setFullscreenPlayer, setOfficialFullscreen: s.setOfficialFullscreen, updatePlayerSettings: s.updatePlayerSettings,
    })),
  );

  const [numBuffer, setNumBuffer] = useState('');
  const [quickToast, setQuickToast] = useState<string | null>(null);
  const numTimerRef = useRef<number | null>(null);
  const flash = (m: string) => { setQuickToast(m); window.setTimeout(() => setQuickToast(null), 2600); };

  useEffect(() => {
    const timers: number[] = [];
    void getGatewayInfoUnified();
    void Promise.all([hydrateLargeData(), detectNetworkRegion()]).then(() => {
      timers.push(window.setTimeout(() => void runDueSilentRefreshes(), 300));
      timers.push(window.setTimeout(() => void runHealthProbe(60), 2500));
    });
    const silentTimer = window.setInterval(() => void runDueSilentRefreshes(), 5 * 60_000);
    const bgTimer = window.setInterval(() => {
      void tickScheduledRecordings();
      void pollLanPushesUnified().then((items) => {
        for (const it of items) {
          if (it.kind === 'play') {
            if (/\.(m3u|txt)(\?|$)/i.test(it.url) && !/\.m3u8(\?|$)/i.test(it.url)) void addM3uSource({ name: it.name, url: it.url }).then(() => flash(`📥 已扫码导入源：${it.name}`));
            else if (playDirectUrl(it.url, it.name)) flash(`📱 扫码直连起播：${it.name}`);
          } else void addM3uSource({ name: it.name, url: it.url }).then(() => flash(`📥 已扫码导入源：${it.name}`)).catch(() => {});
        }
      });
    }, 3000);
    return () => { timers.forEach((t) => window.clearTimeout(t)); window.clearInterval(silentTimer); window.clearInterval(bgTimer); };
  }, [hydrateLargeData, detectNetworkRegion, runHealthProbe, runDueSilentRefreshes, tickScheduledRecordings, addM3uSource, playDirectUrl]);

  useEffect(() => {
    const onDragOver = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const onDrop = async (e: DragEvent) => {
      const f = e.dataTransfer?.files?.[0];
      if (!f || !/\.(m3u8?|txt)$/i.test(f.name)) return;
      e.preventDefault();
      const text = await f.text();
      await addM3uSource({ name: f.name.replace(/\.(m3u8?|txt)$/i, ''), rawContent: text });
      flash(`📂 已拖拽导入播放列表：${f.name}`);
    };
    const onPaste = (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const txt = e.clipboardData?.getData('text')?.trim() || '';
      if (!txt) return;
      if (!txt.includes('\n') && /^(https?|rtmp|rtsp|udp|rtp):\/\/\S+$/i.test(txt)) {
        e.preventDefault();
        if (/\.(m3u|txt)(\?|$)/i.test(txt) && !/\.m3u8(\?|$)/i.test(txt)) void addM3uSource({ name: '剪贴板订阅源', url: txt }).then(() => flash('📋 已从剪贴板导入订阅链接'));
        else if (playDirectUrl(txt, '剪贴板直连流')) flash('▶ 已直接起播剪贴板流地址');
      } else if (/#EXTINF/i.test(txt) || /,#genre#/i.test(txt)) {
        e.preventDefault();
        void addM3uSource({ name: '剪贴板粘贴列表', rawContent: txt }).then(() => flash('📋 已导入剪贴板直播列表'));
      }
    };
    window.addEventListener('dragover', onDragOver); window.addEventListener('drop', onDrop); window.addEventListener('paste', onPaste);
    return () => { window.removeEventListener('dragover', onDragOver); window.removeEventListener('drop', onDrop); window.removeEventListener('paste', onPaste); };
  }, [addM3uSource, playDirectUrl]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches));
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
      const [chNum, list] = [Number(buf), getMergedChannels()];
      const target = chNum >= 1 ? (list[chNum - 1] ?? list.find((m) => m.primary.channelNumber === chNum)) : undefined;
      setNumBuffer(''); if (target) playChannel(target);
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
      } else if (e.key === 'Enter' && numBuffer) { e.preventDefault(); if (numTimerRef.current) window.clearTimeout(numTimerRef.current); commitNumericChannel(numBuffer); }
      else if (e.key.toLowerCase() === 'm' && activeRoute) { e.preventDefault(); updatePlayerSettings({ muted: !playerSettings.muted }); }
      else if (e.key.toLowerCase() === 'f' && activeRoute) { e.preventDefault(); setFullscreenPlayer(!isFullscreenPlayer); }
      else if (tvMode && !isFullscreenPlayer && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); moveSpatialFocus(e.key); }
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
      {quickToast && <div className="pointer-events-none fixed top-14 left-1/2 z-[95] -translate-x-1/2 rounded-full bg-emerald-600/95 px-4 py-1.5 text-xs font-bold text-white shadow-2xl">{quickToast}</div>}
      {numBuffer && <div className="pointer-events-none fixed top-16 right-6 z-[90] rounded-2xl border border-blue-400/40 bg-[#0B0D12]/92 px-5 py-3 text-2xl font-extrabold tracking-widest text-blue-400 tabular-nums shadow-2xl backdrop-blur-xl">CH {numBuffer}</div>}
      <CommandPalette /><MiniPlayer /><Suspense fallback={null}><PlayerOverlay /></Suspense><AppLockOverlay />
    </>
  );
}
export default App;
