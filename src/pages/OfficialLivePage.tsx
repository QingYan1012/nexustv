import React, { useMemo, useState } from 'react';
import { ExternalLink, Maximize2, Play, Radio, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { OFFICIAL_LIVE_CATALOG, officialLiveUrl, type OfficialLiveChannel } from '../data/officialLive';
import { UI } from '../types/iptv';
import { openOfficialWebviewNative } from '../utils/tauriBridge';

declare global {
  interface Window {
    NexusAndroid?: { openOfficialLive: (url: string, title: string) => void };
  }
}

const CATEGORIES: Array<'全部' | OfficialLiveChannel['category']> = ['全部', '央视', 'CGTN', '卫视', '其他'];

export const OfficialLivePage: React.FC = () => {
  const [category, setCategory] = useState<'全部' | OfficialLiveChannel['category']>('央视');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<OfficialLiveChannel>(OFFICIAL_LIVE_CATALOG[0]);
  const [reloadTick, setReloadTick] = useState(0);

  const isAndroidNative = typeof window !== 'undefined' && Boolean(window.NexusAndroid);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OFFICIAL_LIVE_CATALOG.filter((c) => (category === '全部' || c.category === category) && (!q || c.label.toLowerCase().includes(q)));
  }, [category, query]);

  const targetUrl = officialLiveUrl(selected.pid);
  const openNative = (ch: OfficialLiveChannel) => {
    const u = officialLiveUrl(ch.pid);
    if (window.NexusAndroid) window.NexusAndroid.openOfficialLive(u, ch.label);
    else void openOfficialWebviewNative(u, ch.label);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="glass-panel overflow-hidden rounded-3xl p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              <h2 className="text-sm font-bold sm:text-base">{selected.label}</h2>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">{selected.category} · 官方直连</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setReloadTick((k) => k + 1)} className="rounded-xl bg-[var(--bg-elevated)] p-2 hover:bg-[var(--bg-hover)]"><RefreshCw className="h-3.5 w-3.5" /></button>
              <button onClick={() => openNative(selected)} className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"><Maximize2 className="h-3.5 w-3.5" /> 原生全屏播放</button>
              <a href={targetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"><ExternalLink className="h-3.5 w-3.5" /> 直开官网</a>
            </div>
          </div>

          {isAndroidNative ? (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-2xl bg-slate-950 p-6 text-center text-white">
              <Radio className="h-10 w-10 text-blue-400" />
              <p className="text-xs text-slate-300">Android 端采用原生独立内核直连央视频高清源，点击下方按钮立即全屏起播</p>
              <button onClick={() => openNative(selected)} className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg">
                <Play className="h-4 w-4" fill="currentColor" /> 启动 {selected.label} 官方直播
              </button>
            </div>
          ) : (
            <div className="aspect-video overflow-hidden rounded-2xl bg-black">
              <iframe key={`${selected.pid}-${reloadTick}`} src={targetUrl} title={selected.label} allow="autoplay; fullscreen; encrypted-media" className="h-full w-full border-0" />
            </div>
          )}

          <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> 如浏览器受 X-Frame-Options 拦截，点击「原生全屏播放」即可无限制观看</span>
            <span className="shrink-0 tabular-nums">PID: {selected.pid}</span>
          </div>
        </div>

        <div className="glass-panel flex flex-col gap-3 rounded-3xl p-4">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button key={cat} onClick={() => setCategory(cat)} className={UI.pill(category === cat)}>{cat}</button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索央视 / 卫视 / CGTN..." className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pr-3 pl-9 text-xs focus:border-blue-500 focus:outline-none" />
          </div>
          <div className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-1">
            {filtered.map((ch) => {
              const active = ch.pid === selected.pid;
              return (
                <button key={ch.pid} onClick={() => { setSelected(ch); if (isAndroidNative) openNative(ch); }} className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition ${active ? 'border-blue-500/60 bg-blue-600/15' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/30'}`}>
                  <div className="flex items-center gap-3">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${active ? 'bg-blue-600 text-white' : 'bg-[var(--bg-surface)] text-blue-400'}`}><Radio className="h-4 w-4" /></div>
                    <div>
                      <div className="text-xs font-bold sm:text-sm">{ch.label}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{ch.category} · {active ? '正在播放' : '点击直接播放'}</div>
                    </div>
                  </div>
                  <Play className={`h-4 w-4 ${active ? 'text-blue-400' : 'text-[var(--text-muted)]'}`} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
