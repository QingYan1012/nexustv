import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Cast, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Download, Globe, Link2, Lock, Maximize2, Pause, Play, QrCode, RefreshCw, Search, Smartphone, Sparkles, Tv, Volume2, VolumeX, X } from 'lucide-react';
import { LIMITS } from '../contracts';
import { PUBLIC_INDEX_PRESETS } from '../data/presets';
import { useAppStore } from '../store/useAppStore';
import { UI, type ChannelRoute } from '../types/iptv';
import { channelBadgeMeta, classifyLogoPixels, inferInitialLogoInk, resolveChannelLogos, type LogoInkTone } from '../utils/channelMerge';
import { extractPlaylistLinksFromHtml } from '../utils/indexExtractor';
import { fetchTextWithMirrors, parseM3U } from '../utils/m3uParser';
import { castDlnaStream, discoverDlnaDevices, getGatewayInfoUnified, type DlnaDeviceInfo } from '../utils/tauriBridge';

const LazyVideoSurface = lazy(() => import('./VideoSurface').then((m) => ({ default: m.VideoSurface })));
export const ScrollStrip: React.FC<{ children: React.ReactNode; expandable?: boolean; className?: string }> = ({ children, expandable = false, className = '' }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef({ down: false, startX: 0, startLeft: 0, moved: false });
  const [edges, setEdges] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => setEdges([el.scrollLeft > 4, el.scrollLeft + el.clientWidth < el.scrollWidth - 4, el.scrollWidth > el.clientWidth + 4]);
    const onWheel = (e: WheelEvent) => {
      if (expanded || el.scrollWidth <= el.clientWidth + 2) return;
      const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (d !== 0) { e.preventDefault(); el.scrollLeft += d; sync(); }
    };
    sync(); el.addEventListener('wheel', onWheel, { passive: false }); el.addEventListener('scroll', sync, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null; ro?.observe(el);
    return () => { el.removeEventListener('wheel', onWheel); el.removeEventListener('scroll', sync); ro?.disconnect(); };
  }, [expanded, children]);
  const onMouseDown = (e: React.MouseEvent) => {
    if (expanded || e.button !== 0 || !ref.current) return;
    dragRef.current = { down: true, startX: e.clientX, startLeft: ref.current.scrollLeft, moved: false };
    const onMove = (ev: MouseEvent) => { if (!dragRef.current.down || !ref.current) return; const dx = ev.clientX - dragRef.current.startX; if (Math.abs(dx) > 5) dragRef.current.moved = true; ref.current.scrollLeft = dragRef.current.startLeft - dx; };
    const onUp = () => { dragRef.current.down = false; window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };
  const nudge = (dir: -1 | 1) => ref.current?.scrollBy({ left: dir * 280, behavior: 'smooth' });
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      {!expanded && edges[0] && <button type="button" onClick={() => nudge(-1)} className="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]" title="向左滑动"><ChevronLeft className="h-3.5 w-3.5" /></button>}
      <div ref={ref} onMouseDown={onMouseDown} onClickCapture={(e) => { if (dragRef.current.moved) { e.preventDefault(); e.stopPropagation(); dragRef.current.moved = false; } }} className={expanded ? 'flex max-h-40 flex-1 flex-wrap gap-1.5 overflow-y-auto pr-1' : 'no-scrollbar flex min-w-0 flex-1 cursor-grab items-center gap-1.5 overflow-x-auto pb-0.5 select-none active:cursor-grabbing'}>{children}</div>
      {!expanded && edges[1] && <button type="button" onClick={() => nudge(1)} className="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]" title="向右滑动"><ChevronRight className="h-3.5 w-3.5" /></button>}
      {expandable && (edges[2] || expanded) && <button type="button" onClick={() => setExpanded((v) => !v)} className="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">{expanded ? '收起' : '展开'}</button>}
    </div>
  );
};

export const Modal: React.FC<{ open: boolean; onClose: () => void; title?: React.ReactNode; maxWidth?: string; children: React.ReactNode }> = ({ open, onClose, title, maxWidth = 'max-w-md', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className={`glass-panel w-full ${maxWidth} rounded-3xl p-5 text-[var(--text-primary)] shadow-2xl`} onClick={(e) => e.stopPropagation()}>
        {title && <div className="mb-4 flex items-center justify-between gap-2"><div className="flex items-center gap-2 text-base font-bold">{title}</div><button onClick={onClose} className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"><X className="h-4 w-4" /></button></div>}
        {children}
      </div>
    </div>
  );
};
export const NexusLogo: React.FC<{ size?: number; showWordmark?: boolean; compact?: boolean; className?: string }> = ({ size = 34, showWordmark = true, compact = false, className = '' }) => (
  <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className="shrink-0 drop-shadow-[0_4px_12px_rgba(59,130,246,0.3)]">
      <defs><linearGradient id="nexusBg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#0F172A" /><stop offset="100%" stopColor="#1E293B" /></linearGradient><linearGradient id="nexusAccent" x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#3B82F6" /><stop offset="55%" stopColor="#06B6D4" /><stop offset="100%" stopColor="#22D3EE" /></linearGradient></defs>
      <rect x="4" y="4" width="56" height="56" rx="15" fill="url(#nexusBg)" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
      <path d="M17 45V19a2 2 0 0 1 2-2h3.5c.9 0 1.7.45 2.2 1.2L39.3 40.8V19a2 2 0 0 1 2-2H45a2 2 0 0 1 2 2v26a2 2 0 0 1-2 2h-3.5c-.9 0-1.7-.45-2.2-1.2L24.7 23.2V45a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2Z" fill="url(#nexusAccent)" />
      <path d="M29.5 27.6c0-.8.85-1.3 1.55-.9l6.75 3.9c.7.4.7 1.4 0 1.8l-6.75 3.9c-.7.4-1.55-.1-1.55-.9v-7.8Z" fill="#E0F2FE" /><circle cx="49" cy="15" r="3.2" fill="#EF4444" />
    </svg>
    {showWordmark && !compact && <div className="flex flex-col leading-none"><div className="flex items-center gap-1.5"><span className="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">Nexus<span className="text-blue-500">TV</span></span><span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-blue-400">PRO</span></div><span className="mt-0.5 text-[10px] font-medium tracking-wide text-[var(--text-muted)]">UNIFIED IPTV</span></div>}
  </div>
);

const DEAD_LOGOS = new Set<string>();
const LOGO_INK = new Map<string, LogoInkTone>();
const LOGO_SZ = { sm: 'h-6 w-10 rounded-md text-[9px]', md: 'h-8 w-12 rounded-lg text-[10px]', lg: 'h-11 w-16 rounded-2xl text-xs' } as const;
let probeCanvas: HTMLCanvasElement | null = null;
export const ChannelLogo: React.FC<{ name: string; logos?: readonly string[]; size?: 'sm' | 'md' | 'lg'; darkSurface?: boolean; className?: string }> = ({ name, logos, size = 'md', darkSurface = false, className = '' }) => {
  const cands = useMemo(() => resolveChannelLogos(name, logos), [name, logos]);
  const [, bump] = useState(0);
  const src = cands.find((u) => !DEAD_LOGOS.has(u));
  if (src) {
    const canCors = src.includes('jsdelivr.net') || src.startsWith('data:');
    const ink = LOGO_INK.get(src) ?? inferInitialLogoInk(src);
    return (
      <span data-ink={ink} data-surface={darkSurface ? 'dark' : undefined} className={`channel-logo inline-flex shrink-0 items-center justify-center overflow-hidden px-1 py-0.5 select-none ${LOGO_SZ[size]} ${className}`}>
        <img src={src} alt="" loading="lazy" decoding="async" crossOrigin={canCors ? 'anonymous' : undefined} referrerPolicy="no-referrer" className="h-full w-full object-contain" onLoad={(e) => {
          if (!canCors || LOGO_INK.has(src)) return;
          try {
            probeCanvas ??= Object.assign(document.createElement('canvas'), { width: 24, height: 16 });
            const ctx = probeCanvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return;
            ctx.clearRect(0, 0, 24, 16); ctx.drawImage(e.currentTarget, 0, 0, 24, 16);
            const next = classifyLogoPixels(ctx.getImageData(0, 0, 24, 16).data, 24, 16);
            if (LOGO_INK.size > 4096) LOGO_INK.clear();
            LOGO_INK.set(src, next); if (next !== ink) bump((n) => n + 1);
          } catch { /* ignore tainted canvas */ }
        }} onError={() => { if (DEAD_LOGOS.size > 4096) DEAD_LOGOS.clear(); DEAD_LOGOS.add(src); bump((n) => n + 1); }} />
      </span>
    );
  }
  const badge = channelBadgeMeta(name);
  return <span className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br ${badge.tone} px-1 font-extrabold tracking-tight text-white shadow-sm ring-1 ring-white/15 select-none ${LOGO_SZ[size]} ${className}`}>{badge.text}</span>;
};
export const AppLockOverlay: React.FC = () => {
  const { pinLocked, pinLockoutUntil, unlockWithPin } = useAppStore();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!pinLocked) return null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const waitSec = Math.ceil((pinLockoutUntil - Date.now()) / 1000);
    if (waitSec > 0) return setError(`尝试次数过多，请 ${waitSec} 秒后再试`);
    if (!(await unlockWithPin(input))) { const nextWait = Math.ceil((useAppStore.getState().pinLockoutUntil - Date.now()) / 1000); setError(nextWait > 0 ? `连续错误 ${LIMITS.PIN_MAX_ATTEMPTS} 次，已锁定 ${nextWait} 秒` : 'PIN 码不正确'); setInput(''); }
  };
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0B0D12]/95 p-4 backdrop-blur-2xl">
      <form onSubmit={submit} className="glass-panel w-full max-w-xs rounded-3xl p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-400"><Lock className="h-6 w-6" /></div>
        <h2 className="text-base font-bold text-white">NexusTV 已锁定</h2><p className="mt-1 text-xs text-slate-400">请输入 PIN 码解锁（SHA-256 应用锁）</p>
        <input type="password" autoFocus maxLength={LIMITS.PIN_MAX_LEN} value={input} onChange={(e) => { setError(null); setInput(e.target.value); }} placeholder="输入 PIN" className="mt-4 w-full rounded-xl border border-white/15 bg-black/40 px-4 py-2.5 text-center text-base tracking-[0.4em] text-white focus:border-blue-500 focus:outline-none" />
        {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
        <button type="submit" className="mt-4 w-full rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500">解锁进入</button>
      </form>
    </div>
  );
};
export const MiniPlayer: React.FC = () => {
  const { activeRoute, activePlayUrl, isFullscreenPlayer, isPlaying, playerSettings, globalHeaders, cycleRoute, setFullscreenPlayer, setIsPlaying, stopPlayback, updatePlayerSettings } = useAppStore();
  if (!activeRoute || !activePlayUrl || isFullscreenPlayer) return null;
  return (
    <div className="glass-panel fixed right-3 bottom-[4.5rem] left-3 z-40 overflow-hidden rounded-2xl shadow-2xl sm:left-auto sm:w-72 md:right-4 md:bottom-5 md:w-80">
      <div className="relative flex items-center gap-3 p-2 sm:block sm:aspect-video sm:bg-black sm:p-0">
        <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl bg-black sm:h-full sm:w-full sm:rounded-none">
          <Suspense fallback={null}><LazyVideoSurface url={activePlayUrl} userAgent={activeRoute.userAgent || globalHeaders.userAgent || undefined} referrer={activeRoute.referrer} muted={playerSettings.muted} volume={playerSettings.volume} playing={isPlaying} className="h-full w-full" /></Suspense>
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 sm:absolute sm:inset-0 sm:bg-gradient-to-t sm:from-black/80 sm:via-transparent sm:to-black/50 sm:p-2.5 sm:text-white">
          <div className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-1.5"><ChannelLogo name={activeRoute.name} logos={activeRoute.logo ? [activeRoute.logo] : undefined} size="sm" /><span className="truncate text-xs font-bold">{activeRoute.name}</span></span><button onClick={stopPlayback} className="rounded-lg bg-black/30 p-1 hover:bg-red-500/80"><X className="h-3.5 w-3.5" /></button></div>
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button onClick={() => setIsPlaying(!isPlaying)} className="rounded-lg bg-[var(--bg-elevated)] p-1.5 sm:bg-white/15">{isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}</button>
              <button onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })} className="rounded-lg bg-[var(--bg-elevated)] p-1.5 sm:bg-white/15">{playerSettings.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}</button>
              <button onClick={() => cycleRoute(1)} className="rounded-lg bg-[var(--bg-elevated)] px-2 py-1 text-[10px] font-semibold sm:bg-white/15">换源</button>
            </div>
            <button onClick={() => setFullscreenPlayer(true)} className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500"><Maximize2 className="h-3 w-3" /> 全屏</button>
          </div>
        </div>
      </div>
    </div>
  );
};
export const CastModal: React.FC<{ open: boolean; onClose: () => void; route: ChannelRoute; streamUrl: string }> = ({ open, onClose, route, streamUrl }) => {
  const [devices, setDevices] = useState<DlnaDeviceInfo[]>([]);
  const [scanning, setScanning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const scan = async () => {
    setScanning(true); setStatusMsg(null);
    try { const list = await discoverDlnaDevices(); setDevices(list); if (!list.length) setStatusMsg('未发现局域网 DLNA 渲染器'); }
    catch (e) { setStatusMsg(e instanceof Error ? e.message : '扫描失败'); } finally { setScanning(false); }
  };
  useEffect(() => {
    if (!open) return;
    let active = true;
    discoverDlnaDevices().then((l) => { if (active) { setDevices(l); setStatusMsg(l.length ? null : '未发现局域网 DLNA 渲染器'); } }).catch(() => {});
    return () => { active = false; };
  }, [open]);
  return (
    <Modal open={open} onClose={onClose} title={<><Cast className="h-5 w-5 text-blue-400" /><span>DLNA 局域网投屏</span></>}>
      {Boolean(route.userAgent || route.referrer) && <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>该线路携带防盗链头，部分电视直拉可能受限。</span></div>}
      <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-secondary)]"><span>目标流：{route.name}</span><button onClick={scan} disabled={scanning} className="inline-flex items-center gap-1 text-blue-400 hover:underline"><RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />重新扫描</button></div>
      <div className="space-y-2">
        {devices.map((dev) => (
          <button key={dev.id} onClick={async () => { try { await castDlnaStream({ controlUrl: dev.control_url, streamUrl, title: route.name }); setStatusMsg(`已投送至 ${dev.friendly_name}`); } catch (e) { setStatusMsg(e instanceof Error ? e.message : '投屏失败'); } }} className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-left hover:border-blue-500/50">
            <div className="flex items-center gap-2.5"><Tv className="h-4 w-4 text-blue-400" /><div><div className="text-xs font-semibold">{dev.friendly_name}</div><div className="text-[11px] text-[var(--text-muted)]">{dev.host}</div></div></div>
            <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white">推送播放</span>
          </button>
        ))}
      </div>
      {statusMsg && <p className="mt-3 text-center text-xs text-blue-400">{statusMsg}</p>}
    </Modal>
  );
};
export const RemoteModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { activeRoute, isPlaying, setIsPlaying, zapChannel, playerSettings, updatePlayerSettings } = useAppStore();
  const [lanUrl, setLanUrl] = useState(() => `${window.location.origin}/?remote=1`);
  useEffect(() => { if (open) void getGatewayInfoUnified().then((g) => { if (g?.lan_url) setLanUrl(g.lan_url); }); }, [open]);
  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-sm" title={<><Smartphone className="h-5 w-5 text-cyan-400" /><span>手机扫码推源与遥控器</span></>}>
      <div className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-center">
        <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-2xl bg-white p-2 text-slate-900">
          <img src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(lanUrl)}`} alt="QR" className="h-full w-full object-contain" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
          <QrCode className="h-20 w-20" />
        </div>
        <p className="mt-2.5 text-xs text-[var(--text-secondary)]">手机连同一 Wi-Fi 扫码即可推送订阅源或直连流（当前：{activeRoute ? activeRoute.name : '待机中'}）</p>
        <code className="mt-1 break-all text-[11px] text-cyan-400">{lanUrl}</code>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        <button onClick={() => zapChannel('prev')} className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs hover:bg-[var(--bg-hover)]"><ChevronUp className="h-4 w-4" />上一台</button>
        <button onClick={() => setIsPlaying(!isPlaying)} className="flex flex-col items-center gap-1 rounded-xl bg-blue-600 py-2.5 text-xs text-white hover:bg-blue-500">{isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{isPlaying ? '暂停' : '播放'}</button>
        <button onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })} className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs hover:bg-[var(--bg-hover)]">{playerSettings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}静音</button>
        <button onClick={() => zapChannel('next')} className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs hover:bg-[var(--bg-hover)]"><ChevronDown className="h-4 w-4" />下一台</button>
      </div>
    </Modal>
  );
};
export const CommandPalette: React.FC = () => {
  const { commandPaletteOpen: open, setCommandPaletteOpen: setOpen, getMergedChannels, getCurrentProgram, playChannel } = useAppStore();
  const [query, setQuery] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && !open)) { e.preventDefault(); setOpen(!open); }
      else if (e.key === 'Escape' && open) setOpen(false);
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);
  const merged = getMergedChannels();
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return merged.slice(0, 24);
    const out = [];
    for (let i = 0; i < merged.length && out.length < 40; i++) if (merged[i].searchKey.includes(q) || getCurrentProgram(merged[i].primary)?.title.toLowerCase().includes(q)) out.push(merged[i]);
    return out;
  }, [merged, query, getCurrentProgram]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/70 px-4 pt-16 backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div className="glass-panel w-full max-w-xl overflow-hidden rounded-3xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5"><Search className="h-4 w-4 text-blue-400" /><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="毫秒级全局搜索频道、分组或节目 (按 / 或 Ctrl+K)..." className="w-full bg-transparent text-sm text-[var(--text-primary)] focus:outline-none" /><kbd className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">ESC</kbd></div>
        <div className="max-h-96 overflow-y-auto p-2">
          {results.length === 0 ? <p className="py-10 text-center text-xs text-[var(--text-muted)]">未匹配到相关频道或节目</p> : results.map((ch) => {
            const prog = getCurrentProgram(ch.primary);
            return (
              <button key={ch.key} onClick={() => { playChannel(ch); setOpen(false); }} className="flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left hover:bg-[var(--bg-hover)]">
                <div className="flex min-w-0 items-center gap-2.5"><ChannelLogo name={ch.displayName} logos={ch.logoCandidates} /><div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate text-sm font-semibold">{ch.displayName}</span><span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-400">{ch.group}</span>{ch.routes.length > 1 && <span className="inline-flex items-center gap-0.5 text-[10px] text-cyan-400"><Sparkles className="h-2.5 w-2.5" />{ch.routes.length}路</span>}</div>{prog && <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">正在播出：{prog.title}</p>}</div></div>
                <Play className="h-4 w-4 shrink-0 text-blue-400" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
export const PublicIndexModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const importSelectedIndexChannels = useAppStore((s) => s.importSelectedIndexChannels);
  const [indexUrl, setIndexUrl] = useState(PUBLIC_INDEX_PRESETS[0].url);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractedLinks, setExtractedLinks] = useState<string[]>([]);
  const [results, setResults] = useState<ChannelRoute[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const searchFromPlaylist = async (targetUrl: string) => {
    setLoading(true); setError(null); setSelectedIds(new Set());
    try {
      const text = await fetchTextWithMirrors(targetUrl);
      const t = text.trimStart();
      if (t.startsWith('<!') || t.toLowerCase().startsWith('<html')) {
        const links = extractPlaylistLinksFromHtml(text, targetUrl);
        setExtractedLinks(links); setResults([]);
        if (!links.length) setError('未在该网页中提取到 .m3u / .m3u8 / .txt 订阅链接');
        return;
      }
      setExtractedLinks([]);
      const parsed = parseM3U(text, 'public-index', '公开索引');
      const q = query.trim().toLowerCase();
      const matched = q ? parsed.channels.filter((c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)) : parsed.channels;
      setResults(matched.slice(0, LIMITS.MAX_PUBLIC_INDEX_RESULTS));
      if (!matched.length) setError('未找到匹配台名的频道');
    } catch (err) { setError(err instanceof Error ? err.message : '抓取索引失败'); } finally { setLoading(false); }
  };

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-2xl" title={<><Globe className="h-5 w-5 text-pink-400" /><span>按台名检索公开直播源索引</span></>}>
      <div className="mb-3 flex flex-wrap gap-1.5">{PUBLIC_INDEX_PRESETS.map((p) => <button key={p.url} onClick={() => setIndexUrl(p.url)} className={UI.pill(indexUrl === p.url)}>{p.label}</button>)}</div>
      <div className="grid gap-2 sm:grid-cols-[1fr_180px_auto]">
        <input value={indexUrl} onChange={(e) => setIndexUrl(e.target.value)} placeholder="公开 M3U / HTML 索引地址" className={UI.input} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="台名关键词 (如 CCTV)" className={UI.input} />
        <button onClick={() => searchFromPlaylist(indexUrl)} disabled={loading} className={UI.btnPrimary}><Search className="h-3.5 w-3.5" /> {loading ? '检索中...' : '抓取检索'}</button>
      </div>
      {error && <p className="mt-2.5 text-xs text-red-400">{error}</p>}
      {extractedLinks.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <div className="text-xs font-semibold">检测到网页内嵌订阅源（点击继续解析）：</div>
          {extractedLinks.map((lnk) => <button key={lnk} onClick={() => { setIndexUrl(lnk); void searchFromPlaylist(lnk); }} className="flex w-full items-center gap-2 truncate rounded-lg px-2 py-1.5 text-left text-xs text-blue-400 hover:bg-[var(--bg-hover)]"><Link2 className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{lnk}</span></button>)}
        </div>
      )}
      {results.length > 0 && (
        <>
          <div className="mt-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>匹配前 {results.length} 条结果（已选 {selectedIds.size} 条）</span>
            <div className="flex gap-2">
              <button onClick={() => setSelectedIds(new Set(results.map((r) => r.id)))} className="text-blue-400 hover:underline">全选</button>
              <button onClick={() => { importSelectedIndexChannels(results.filter((r) => selectedIds.has(r.id))); onClose(); }} disabled={!selectedIds.size} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white disabled:opacity-40"><Download className="h-3.5 w-3.5" /> 导入所选</button>
            </div>
          </div>
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
            {results.map((r) => {
              const checked = selectedIds.has(r.id);
              return (
                <button key={r.id} onClick={() => { const n = new Set(selectedIds); if (checked) n.delete(r.id); else n.add(r.id); setSelectedIds(n); }} className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${checked ? 'bg-blue-600/20 ring-1 ring-blue-500/50' : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'}`}>
                  <div className="min-w-0 pr-2"><div className="truncate font-medium">{r.name}</div><div className="truncate text-[11px] text-[var(--text-muted)]">{r.group} · {r.url}</div></div>
                  {checked && <Check className="h-4 w-4 shrink-0 text-blue-400" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
};
