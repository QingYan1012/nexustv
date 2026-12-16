import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Clock, Database, Download, Eye, Film, Flame, Globe, Lock, Maximize2, Minimize2, Play, Radio, RefreshCw, RotateCcw, Search, Shield, ShieldCheck, Sliders, Smartphone, Sparkles, Star, Tv, Upload } from 'lucide-react';
import { isValidPinFormat, LIMITS } from '../contracts';
import { ChannelLogo, ScrollStrip } from '../components/Overlays';
import { fetchOfficialBatchEpg, OFFICIAL_LIVE_CATALOG, officialBackupUrl, officialLiveUrl, type OfficialLiveChannel, type OfficialQuality } from '../data/officialLive';
import { useAppStore } from '../store/useAppStore';
import { UI, type ChannelRoute } from '../types/iptv';
import { controlOfficialEmbedUnified, isNativeEmbedCapable, setDeviceOrientation, setImmersiveMode } from '../utils/tauriBridge';

export const DashboardPage: React.FC = () => {
  const { favorites, history, probing, probeProgress, getMergedChannels, getEnabledChannels, getCurrentProgram, playChannel, runHealthProbe, setActiveTab } = useAppStore();
  const [enabledRoutes, merged] = [getEnabledChannels(), getMergedChannels()];
  const favChannels = useMemo(() => merged.filter((m) => m.isFavorite).slice(0, 8), [merged]);
  const healthyCount = useMemo(() => enabledRoutes.filter((r) => r.health === 'healthy').length, [enabledRoutes]);
  const spotlight = favChannels[0] ?? merged[0];
  const spotlightProg = spotlight ? getCurrentProgram(spotlight.primary) : undefined;
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {spotlight && (
        <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-gradient-to-br from-slate-900 via-blue-950/85 to-slate-900 p-5 text-white shadow-xl sm:p-8">
          <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 px-3 py-1 text-xs font-medium text-blue-300"><Flame className="h-3.5 w-3.5" /> 智能多源聚合 · 按 / 键秒搜 · 数字键 0-9 直达</div>
              <div className="flex items-center gap-3.5"><ChannelLogo name={spotlight.displayName} logos={spotlight.logoCandidates} size="lg" darkSurface /><h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{spotlight.displayName}</h2></div>
              <p className="text-xs text-slate-300 sm:text-sm">{spotlightProg ? `正在热播：《${spotlightProg.title}》 — ${spotlightProg.description || spotlight.group}` : `${spotlight.group} · 已聚合 ${spotlight.routes.length} 条高可用线路`}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button onClick={() => playChannel(spotlight)} className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500 sm:text-sm"><Play className="h-4 w-4" fill="currentColor" /> 立即播放</button>
                <button onClick={() => setActiveTab('official')} className="inline-flex items-center gap-1.5 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-semibold hover:bg-white/20 sm:text-sm"><Radio className="h-4 w-4 text-cyan-300" /> 央视频官方直连</button>
                <button onClick={() => setActiveTab('sources')} className="inline-flex items-center gap-1.5 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-semibold hover:bg-white/20 sm:text-sm"><Database className="h-4 w-4 text-emerald-300" /> 管理订阅源</button>
              </div>
            </div>
            <button onClick={() => void runHealthProbe(120)} disabled={probing} className="inline-flex items-center gap-1.5 self-start rounded-2xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs font-medium hover:bg-black/55 disabled:opacity-50 md:self-end"><RefreshCw className={`h-3.5 w-3.5 ${probing ? 'animate-spin text-blue-400' : 'text-emerald-400'}`} /> {probing ? `并发测活 (${probeProgress.done}/${probeProgress.total})` : '一键并发测活'}</button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[{ label: '聚合频道数', val: merged.length, sub: '自动归并同名台', icon: Tv, color: 'text-blue-400' }, { label: '总备用线路', val: enabledRoutes.length, sub: '单台最高 20 路切换', icon: Sparkles, color: 'text-cyan-400' }, { label: '收藏置顶', val: favorites.length, sub: '优先排布展示', icon: Star, color: 'text-amber-400' }, { label: '健康在线源', val: healthyCount, sub: '2-Hop 媒体段核验', icon: Activity, color: 'text-emerald-400' }].map(({ label, val, sub, icon: Icon, color }) => (
          <div key={label} className="glass-panel rounded-2xl p-4"><div className="flex items-center justify-between"><span className="text-xs text-[var(--text-secondary)]">{label}</span><Icon className={`h-4 w-4 ${color}`} /></div><div className="mt-2 text-2xl font-extrabold tabular-nums">{val}</div><div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{sub}</div></div>
        ))}
      </div>
      <section className="space-y-3">
        <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-sm font-bold"><Star className="h-4 w-4 text-amber-400" /> 精选收藏频道</h3><button onClick={() => setActiveTab('live')} className="text-xs text-blue-400 hover:underline">全部频道 →</button></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(favChannels.length > 0 ? favChannels : merged.slice(0, 8)).map((ch) => {
            const prog = getCurrentProgram(ch.primary);
            return (
              <button key={ch.key} onClick={() => playChannel(ch)} className="glass-panel group flex flex-col justify-between rounded-2xl p-3.5 text-left transition hover:border-blue-500/50">
                <div className="flex items-start justify-between gap-2"><div className="flex min-w-0 items-center gap-2.5"><ChannelLogo name={ch.displayName} logos={ch.logoCandidates} /><div className="min-w-0"><div className="truncate text-sm font-bold group-hover:text-blue-400">{ch.displayName}</div><div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{ch.group} · {ch.routes.length} 路</div></div></div>{ch.primary.quality && <span className="shrink-0 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-400">{ch.primary.quality}</span>}</div>
                <div className="mt-3 truncate text-xs text-[var(--text-secondary)]">{prog ? `直播：${prog.title}` : `延迟：${ch.primary.latencyMs ? `${ch.primary.latencyMs}ms` : '就绪'}`}</div>
              </button>
            );
          })}
        </div>
      </section>
      {history.length > 0 && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold"><Clock className="h-4 w-4 text-cyan-400" /> 最近观看记录</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {history.slice(0, 8).map((item) => {
              const target = merged.find((m) => m.key === item.channelKey);
              return <button key={item.channelKey} onClick={() => target && playChannel(target)} disabled={!target} className="glass-panel flex items-center justify-between rounded-2xl px-3 py-2.5 text-left hover:border-blue-500/40 disabled:opacity-50"><div className="flex min-w-0 items-center gap-2.5 pr-2"><ChannelLogo name={item.channelName} logos={target?.logoCandidates ?? (item.logo ? [item.logo] : undefined)} size="sm" /><div className="min-w-0"><div className="truncate text-xs font-bold">{item.channelName}</div><div className="truncate text-[11px] text-[var(--text-muted)]">{item.programTitle || item.group}</div></div></div><Play className="h-3.5 w-3.5 shrink-0 text-blue-400" /></button>;
            })}
          </div>
        </section>
      )}
    </div>
  );
};

interface VodItem { id: string; title: string; year: number; category: '电影' | '剧集' | '纪录片'; rating: string; duration: string; poster: string; streamUrl: string; summary: string; }
const DEMO_VOD: VodItem[] = [
  { id: 'vod-1', title: 'Big Buck Bunny (4K 演示)', year: 2025, category: '电影', rating: '8.9', duration: '10m', poster: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=600&q=75', streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', summary: '开源 4K 高帧率动画测试片源，支持自适应码率与倍速播放。' },
  { id: 'vod-2', title: 'Sintel 龙之传说 (HDR)', year: 2024, category: '电影', rating: '9.2', duration: '15m', poster: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=75', streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8', summary: 'Blender 基金会奇幻短片，展示暗场细节与环绕声轨。' },
  { id: 'vod-3', title: '深海蓝星纪录片 S01', year: 2026, category: '纪录片', rating: '9.5', duration: '45m', poster: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=600&q=75', streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8', summary: '探索地球海洋深处的奇异生态与洋流系统。' },
  { id: 'vod-4', title: '未来都市建筑志 S02', year: 2026, category: '剧集', rating: '8.7', duration: '8 集', poster: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=75', streamUrl: 'https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8', summary: '从东京到北欧，记录下一代低碳垂直城市的设计理念。' },
];

export const VodPage: React.FC = () => {
  const { channels, playChannel } = useAppStore();
  const [cat, setCat] = useState<'全部' | VodItem['category']>('全部');
  const [query, setQuery] = useState('');
  const [size, setSize] = useState<'M' | 'L' | 'XL'>('L');
  const filtered = useMemo(() => {
    const all: VodItem[] = [...DEMO_VOD, ...channels.filter((c) => c.isVod).slice(0, LIMITS.MAX_VOD_IMPORT_ITEMS).map((c): VodItem => ({ id: c.id, title: c.name, year: 2026, category: '电影', rating: 'HD', duration: c.sourceName, poster: c.logo || DEMO_VOD[0].poster, streamUrl: c.url, summary: `${c.group} · ${c.sourceName}` }))];
    const q = query.trim().toLowerCase();
    return all.filter((v) => (cat === '全部' || v.category === cat) && (!q || v.title.toLowerCase().includes(q)));
  }, [channels, cat, query]);
  const startVod = (v: VodItem) => {
    const route: ChannelRoute = { id: v.id, sourceId: 'vod', sourceName: '影视点播', name: v.title, url: v.streamUrl, group: v.category, health: 'healthy' };
    playChannel({ key: v.id, displayName: v.title, primary: route, routes: [route], qualities: ['4K'], logoCandidates: [v.poster], group: v.category, isFavorite: false, searchKey: v.title.toLowerCase() }, route);
  };
  const cols = size === 'M' ? 'sm:grid-cols-3 lg:grid-cols-5' : size === 'L' ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3';
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">{(['全部', '电影', '剧集', '纪录片'] as const).map((c) => <button key={c} onClick={() => setCat(c)} className={UI.pill(cat === c)}>{c}</button>)}</div>
        <div className="flex items-center gap-2">
          <div className="relative"><Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索片库..." className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-3 pl-8 text-xs focus:outline-none" /></div>
          {(['M', 'L', 'XL'] as const).map((s) => <button key={s} onClick={() => setSize(s)} className={`rounded-lg px-2 py-1 text-xs ${size === s ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'}`}>{s}</button>)}
        </div>
      </div>
      <div className={`grid gap-4 ${cols}`}>
        {filtered.map((item) => (
          <div key={item.id} className="glass-panel group flex flex-col overflow-hidden rounded-3xl">
            <div className="relative aspect-[16/10] overflow-hidden bg-slate-900"><img src={item.poster} alt={item.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" /><span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-amber-400"><Star className="h-3 w-3" fill="currentColor" /> {item.rating}</span></div>
            <div className="flex flex-1 flex-col justify-between p-4"><div><div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]"><Film className="h-3 w-3 text-blue-400" /> {item.category} · {item.year} · {item.duration}</div><h3 className="mt-1 text-sm font-bold">{item.title}</h3><p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{item.summary}</p></div><button onClick={() => startVod(item)} className={`${UI.btnPrimary} mt-3 w-full`}><Play className="h-3.5 w-3.5" fill="currentColor" /> 立即点播</button></div>
          </div>
        ))}
      </div>
    </div>
  );
};
const OFFICIAL_CATS: Array<'全部' | OfficialLiveChannel['category']> = ['全部', '央视', 'CGTN', '卫视', '其他'];
const OFFICIAL_Q: Array<[OfficialQuality, string]> = [['fhd', '1080P'], ['hd', '720P'], ['sd', '540P']];
export const OfficialLivePage: React.FC = () => {
  const { officialPid, officialFullscreen, commandPaletteOpen, pinLocked, openOfficialChannel, setOfficialFullscreen, getCurrentProgram } = useAppStore();
  const [category, setCategory] = useState<'全部' | OfficialLiveChannel['category']>('央视');
  const [query, setQuery] = useState('');
  const [pureMode, setPureMode] = useState(true);
  const [quality, setQuality] = useState<OfficialQuality>(() => (localStorage.getItem('nexus_ysp_q') as OfficialQuality) || 'fhd');
  const [useBackup, setUseBackup] = useState(false);
  const [rotated, setRotated] = useState(false);
  const [nowEpg, setNowEpg] = useState<Record<string, string>>({});
  const stageRef = useRef<HTMLDivElement | null>(null);
  const nativeCapable = isNativeEmbedCapable();
  const selected = useMemo(() => OFFICIAL_LIVE_CATALOG.find((c) => c.pid === officialPid) ?? OFFICIAL_LIVE_CATALOG[0], [officialPid]);
  const backupUrl = officialBackupUrl(selected);
  const targetUrl = useBackup && backupUrl ? backupUrl : officialLiveUrl(selected.pid);
  const filtered = useMemo(() => { const q = query.trim().toLowerCase(); return OFFICIAL_LIVE_CATALOG.filter((c) => (category === '全部' || c.category === category) && (!q || c.label.toLowerCase().includes(q))); }, [category, query]);

  useEffect(() => {
    let alive = true;
    void fetchOfficialBatchEpg().then((progs) => {
      if (!alive || !progs.length) return;
      const [now, map]: [number, Record<string, string>] = [Date.now(), {}];
      for (const p of progs) if (p.start <= now && now < p.end) map[p.channelId] = p.title;
      setNowEpg(map);
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!nativeCapable) return;
    const syncBounds = (act: 'mount' | 'bounds') => {
      const el = stageRef.current;
      if (!el || commandPaletteOpen || pinLocked) { void controlOfficialEmbedUnified({ action: 'bounds', width: 0, height: 0, pureMode }); return; }
      const r = el.getBoundingClientRect();
      const top = Math.max(r.top, officialFullscreen ? 40 : 48);
      void controlOfficialEmbedUnified({ action: act, url: targetUrl, x: r.left, y: top, width: r.width, height: Math.max(0, r.bottom - top), pureMode });
    };
    syncBounds('mount');
    const t1 = window.setTimeout(() => { syncBounds('bounds'); void controlOfficialEmbedUnified({ action: 'quality', url: quality }); }, 150);
    const ro = typeof ResizeObserver !== 'undefined' && stageRef.current ? new ResizeObserver(() => syncBounds('bounds')) : null;
    if (ro && stageRef.current) ro.observe(stageRef.current);
    const onLayout = () => syncBounds('bounds');
    window.addEventListener('resize', onLayout); window.addEventListener('scroll', onLayout, true);
    return () => { window.clearTimeout(t1); ro?.disconnect(); window.removeEventListener('resize', onLayout); window.removeEventListener('scroll', onLayout, true); };
  }, [nativeCapable, targetUrl, officialFullscreen, commandPaletteOpen, pinLocked, pureMode, quality]);

  useEffect(() => { setImmersiveMode(officialFullscreen); if (!officialFullscreen && !rotated) setDeviceOrientation('auto'); }, [officialFullscreen, rotated]);
  useEffect(() => () => { void controlOfficialEmbedUnified({ action: 'close' }); setImmersiveMode(false); setDeviceOrientation('auto'); }, []);

  const togglePure = () => { const next = !pureMode; setPureMode(next); void controlOfficialEmbedUnified({ action: 'pure', pureMode: next }); };
  const pickQuality = (q: OfficialQuality) => { setQuality(q); try { localStorage.setItem('nexus_ysp_q', q); } catch { /* ignore */ } void controlOfficialEmbedUnified({ action: 'quality', url: q }); };
  const toggleFull = () => { const next = !officialFullscreen; setOfficialFullscreen(next); if (next) setDeviceOrientation('landscape'); };
  const toggleRotate = () => { const next = !rotated; setRotated(next); setDeviceOrientation(next ? 'landscape' : 'auto'); };
  const liveTitle = (ch: OfficialLiveChannel) => nowEpg[ch.label.split(' ')[0]] ?? getCurrentProgram({ id: ch.pid, sourceId: 'ysp', sourceName: '央视频', name: ch.label, url: '', group: ch.category, health: 'healthy' })?.title;

  return (
    <div className="mx-auto max-w-7xl space-y-3 sm:space-y-4">
      <div className="grid gap-3 md:grid-cols-[1.2fr_1fr] landscape:sm:grid-cols-[1.15fr_1fr]">
        <div className={officialFullscreen ? 'fixed inset-0 z-50 flex flex-col bg-black text-white' : 'glass-panel sticky top-12 z-20 overflow-hidden rounded-3xl p-3 sm:p-4 md:static'}>
          <div className={`flex flex-wrap items-center justify-between gap-2 ${officialFullscreen ? 'h-10 shrink-0 bg-[#0B0D12]/95 px-3' : 'mb-2.5'}`}>
            <div className="flex min-w-0 items-center gap-2"><span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" /><ChannelLogo name={selected.label} size="sm" darkSurface={officialFullscreen} /><h2 className="truncate text-xs font-bold sm:text-sm">{selected.label}</h2><span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">{useBackup && backupUrl ? '央视网备线' : '央视频秒切'}</span></div>
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
              {(!useBackup || !backupUrl) && OFFICIAL_Q.map(([q, lb]) => <button key={q} onClick={() => pickQuality(q)} className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${quality === q ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>{lb}</button>)}
              {backupUrl && <button onClick={() => setUseBackup((v) => !v)} className={`rounded-xl px-2.5 py-1 text-[11px] font-medium ${useBackup ? 'bg-purple-500/25 text-purple-300' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>{useBackup ? '切回央视频' : '央视网备源'}</button>}
              <button onClick={togglePure} className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-medium ${pureMode ? 'bg-cyan-500/15 text-cyan-400' : 'bg-amber-500/20 text-amber-300'}`}><Eye className="h-3 w-3" /> {pureMode ? '纯净画面' : '原版/登录'}</button>
              <button onClick={() => void controlOfficialEmbedUnified({ action: 'reload', pureMode })} className="rounded-xl bg-[var(--bg-elevated)] p-1.5 hover:bg-[var(--bg-hover)]" title="重新加载"><RefreshCw className="h-3.5 w-3.5" /></button>
              <button onClick={toggleRotate} className="rounded-xl bg-[var(--bg-elevated)] p-1.5 md:hidden" title="横竖屏切换"><Smartphone className="h-3.5 w-3.5" /></button>
              <button onClick={toggleFull} className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500">{officialFullscreen ? <><Minimize2 className="h-3 w-3" /> 退出全屏</> : <><Maximize2 className="h-3 w-3" /> 全屏</>}</button>
            </div>
          </div>
          <div ref={stageRef} className={officialFullscreen ? 'relative flex-1 bg-black' : 'relative aspect-video overflow-hidden rounded-2xl bg-black'}>
            {nativeCapable ? <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">正在直连 {selected.label}{liveTitle(selected) ? ` · 《${liveTitle(selected)}》` : ''}...</div> : <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-xs text-slate-300"><Radio className="h-7 w-7 text-blue-400" /><span>请在 NexusTV 客户端内直接观看央视频</span></div>}
          </div>
          {!officialFullscreen && <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]"><span className="inline-flex items-center gap-1 truncate"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" /> 页内 Vue 零刷页秒切 · 零类名纯净隔离 · 16s 卡顿自动灾备央视网</span><span className="shrink-0 tabular-nums">PID: {selected.pid}</span></div>}
        </div>
        <div className="glass-panel flex flex-col gap-2.5 rounded-3xl p-3 sm:p-4">
          <ScrollStrip>{OFFICIAL_CATS.map((cat) => <button key={cat} onClick={() => setCategory(cat)} className={`shrink-0 ${UI.pill(category === cat)}`}>{cat}</button>)}</ScrollStrip>
          <div className="relative"><Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索央视 / 卫视 / CGTN..." className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pr-3 pl-8 text-xs focus:border-blue-500 focus:outline-none" /></div>
          <div className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-1">
            {filtered.map((ch) => {
              const [active, prog] = [ch.pid === selected.pid, liveTitle(ch)];
              return (
                <button key={ch.pid} tabIndex={0} data-dpad-item onClick={() => { setUseBackup(false); openOfficialChannel(ch.pid, officialFullscreen); }} className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-left transition ${active ? 'border-blue-500/60 bg-blue-600/15' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/30'}`}>
                  <div className="flex min-w-0 items-center gap-2.5"><ChannelLogo name={ch.label} /><div className="min-w-0"><div className="truncate text-xs font-bold sm:text-sm">{ch.label}</div><div className="truncate text-[11px] text-[var(--text-muted)]">{prog ? `正在播出：《${prog}》` : `${ch.category} · ${active ? '播放中' : '点击秒切直连'}`}</div></div></div>
                  <Play className={`h-4 w-4 shrink-0 ${active ? 'text-blue-400' : 'text-[var(--text-muted)]'}`} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { playerSettings, updatePlayerSettings, globalHeaders, updateGlobalHeaders, pinHash, setPinLock, clearPinLock, lockApp, exportBackupJson, importBackupJson, resetDemoData } = useAppStore();
  const [uaDraft, setUaDraft] = useState<string | null>(null);
  const [headersDraft, setHeadersDraft] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  const uaInput = uaDraft ?? globalHeaders.userAgent;
  const headersInput = headersDraft ?? globalHeaders.customHeaders;
  const sliders = [
    { label: '高延迟降权阈值（超限沉底保留备源）', text: `${playerSettings.maxLatencyMs ?? LIMITS.LATENCY_DEFAULT_MS} ms`, min: LIMITS.LATENCY_MIN_MS, max: LIMITS.LATENCY_MAX_MS, step: 100, val: playerSettings.maxLatencyMs ?? LIMITS.LATENCY_DEFAULT_MS, set: (v: number) => updatePlayerSettings({ maxLatencyMs: v }) },
    { label: '单路重试等待时间（超时切备用源）', text: `${playerSettings.retryDelaySec} 秒`, min: LIMITS.RETRY_MIN_SEC, max: LIMITS.RETRY_MAX_SEC, step: 1, val: playerSettings.retryDelaySec, set: (v: number) => updatePlayerSettings({ retryDelaySec: v }) },
    { label: '每条线路最大重试次数', text: `${playerSettings.maxRetriesPerRoute} 次`, min: 1, max: LIMITS.RETRY_MAX_COUNT, step: 1, val: playerSettings.maxRetriesPerRoute, set: (v: number) => updatePlayerSettings({ maxRetriesPerRoute: v }) },
    { label: 'OSD 自动隐藏时间', text: `${playerSettings.osdTimeoutSec} 秒`, min: LIMITS.OSD_MIN_SEC, max: LIMITS.OSD_MAX_SEC, step: 1, val: playerSettings.osdTimeoutSec, set: (v: number) => updatePlayerSettings({ osdTimeoutSec: v }) },
    { label: 'OSD 面板不透明度', text: `${Math.round(playerSettings.osdOpacity * 100)}%`, min: LIMITS.OSD_MIN_OPACITY, max: LIMITS.OSD_MAX_OPACITY, step: 0.05, val: playerSettings.osdOpacity, set: (v: number) => updatePlayerSettings({ osdOpacity: v }) },
  ];

  const handleExport = async () => {
    const fname = `nexustv-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([exportBackupJson()], { type: 'application/json' });
    const file = typeof File !== 'undefined' ? new File([blob], fname, { type: 'application/json' }) : null;
    if (file && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: fname }); setMsg('已通过系统面板分享导出'); return; } catch { /* fallback */ }
    }
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: fname }).click();
    URL.revokeObjectURL(url);
    setMsg('备份文件已导出');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {msg && <div className="rounded-2xl bg-blue-600/15 px-4 py-2.5 text-xs text-blue-400">{msg}</div>}
      <div className="glass-panel space-y-4 rounded-3xl p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Sliders className="h-4 w-4 text-blue-400" /> 播放器与 OSD 交互策略</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {sliders.map((sl) => (
            <label key={sl.label} className="space-y-1 text-xs">
              <div className="flex justify-between"><span>{sl.label}</span><span className="text-blue-400 tabular-nums">{sl.text}</span></div>
              <input type="range" min={sl.min} max={sl.max} step={sl.step} value={sl.val} onChange={(e) => sl.set(Number(e.target.value))} className="w-full accent-blue-500" />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-5 pt-1 text-xs">
          {([
            ['自动过滤广告与购物频道', playerSettings.filterAds !== false, (v: boolean) => updatePlayerSettings({ filterAds: v })],
            ['显示频道台号', playerSettings.showChannelNumbers, (v: boolean) => updatePlayerSettings({ showChannelNumbers: v })],
            ['直播列表右侧实时画面预览', playerSettings.enableLiveCardPreview, (v: boolean) => updatePlayerSettings({ enableLiveCardPreview: v })],
            ['电子节目单顶部小窗预览', playerSettings.showGuidePreview, (v: boolean) => updatePlayerSettings({ showGuidePreview: v })],
          ] as const).map(([label, checked, onChange]) => (
            <label key={label} className="inline-flex items-center gap-2"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-blue-600" /> {label}</label>
          ))}
        </div>
      </div>
      <div className="glass-panel space-y-3 rounded-3xl p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Globe className="h-4 w-4 text-cyan-400" /> 全局请求头 (User-Agent / 防盗链)</h2>
        <input value={uaInput} onChange={(e) => setUaDraft(e.target.value)} placeholder="默认 User-Agent (如 OkHttp/4.12.0 或 APTV/1.0)" className={UI.input} />
        <textarea value={headersInput} onChange={(e) => setHeadersDraft(e.target.value)} rows={2} placeholder="附加请求头（每行 Key: Value）" className={UI.input} />
        <button onClick={() => { updateGlobalHeaders({ userAgent: uaInput.trim(), customHeaders: headersInput.trim() }); setUaDraft(null); setHeadersDraft(null); setMsg('全局请求头已保存'); }} className={UI.btnPrimary}>保存请求头配置</button>
      </div>
      <div className="glass-panel space-y-3 rounded-3xl p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Shield className="h-4 w-4 text-amber-400" /> 应用安全锁 (128-bit 盐 + SHA-256 + 防爆破冷却)</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input type="password" maxLength={LIMITS.PIN_MAX_LEN} value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="设置 4-8 位 PIN 码" className={`${UI.input} max-w-[200px]`} />
          <button onClick={async () => { if (!isValidPinFormat(pinInput)) { setMsg('PIN 码需为 4-8 位非空字符'); return; } await setPinLock(pinInput); setPinInput(''); setMsg('PIN 安全锁已启用'); }} className={UI.btnPrimary}>{pinHash ? '更新 PIN' : '启用 PIN 锁'}</button>
          {pinHash && (
            <>
              <button onClick={lockApp} className="inline-flex items-center gap-1 rounded-2xl bg-amber-500/20 px-3.5 py-2 text-xs text-amber-400"><Lock className="h-3.5 w-3.5" /> 立即锁定</button>
              <button onClick={() => { clearPinLock(); setMsg('已移除 PIN 锁'); }} className="rounded-2xl bg-red-500/15 px-3.5 py-2 text-xs text-red-400">清除密码</button>
            </>
          )}
        </div>
      </div>
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExport} className={UI.btnPrimary}><Download className="h-3.5 w-3.5" /> 导出配置备份 (.json)</button>
          <button onClick={() => backupFileRef.current?.click()} className={UI.btnGhost}><Upload className="h-3.5 w-3.5" /> 导入恢复备份</button>
          <input ref={backupFileRef} type="file" accept=".json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { importBackupJson(await f.text()); setUaDraft(null); setHeadersDraft(null); setMsg('配置备份已恢复'); } catch { setMsg('备份 JSON 格式无效'); } e.target.value = ''; }} className="hidden" />
        </div>
        <button onClick={() => { resetDemoData(); setUaDraft(null); setHeadersDraft(null); setMsg('已清空压缩缓存并恢复出厂演示数据'); }} className="inline-flex items-center gap-1.5 rounded-2xl bg-red-500/15 px-4 py-2 text-xs font-medium text-red-400 hover:bg-red-500/25"><RotateCcw className="h-3.5 w-3.5" /> 恢复默认演示数据</button>
      </div>
    </div>
  );
};
