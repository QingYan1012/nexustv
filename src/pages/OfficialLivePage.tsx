import React, { useMemo, useRef, useState } from 'react';
import {
  Maximize,
  Minimize2,
  Play,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  OFFICIAL_LIVE_CATALOG,
  officialLiveUrl,
  type OfficialLiveChannel,
} from '../data/officialLive';

const CATEGORIES = ['全部', '央视', 'CGTN', '卫视', '其他'] as const;

export const OfficialLivePage: React.FC = () => {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('全部');
  const [query, setQuery] = useState('');
  const [activeChannel, setActiveChannel] = useState<OfficialLiveChannel>(
    OFFICIAL_LIVE_CATALOG[0],
  );
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isTheaterExpanded, setIsTheaterExpanded] = useState(false);
  const theaterRef = useRef<HTMLDivElement | null>(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OFFICIAL_LIVE_CATALOG.filter((ch) => {
      if (category !== '全部' && ch.category !== category) return false;
      if (q && !ch.label.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, query]);

  const activeUrl = officialLiveUrl(activeChannel.pid);

  const hasAndroidBridge = () =>
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { NexusAndroid?: { openOfficialLive?: (u: string, t: string) => void } }).NexusAndroid?.openOfficialLive);

  const openChannel = (ch: OfficialLiveChannel) => {
    setActiveChannel(ch);
    const bridge = (window as unknown as { NexusAndroid?: { openOfficialLive?: (u: string, t: string) => void } }).NexusAndroid;
    if (bridge?.openOfficialLive) {
      bridge.openOfficialLive(officialLiveUrl(ch.pid), ch.label);
    }
  };

  const toggleFullscreen = () => {
    if (hasAndroidBridge()) {
      openChannel(activeChannel);
      return;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      theaterRef.current?.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 md:p-6">
      {/* Inline Official Live Player Theater (No Redirect / Direct Playback) */}
      <section
        ref={theaterRef}
        className={`overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[#080A0F] text-white shadow-2xl ${
          isTheaterExpanded ? 'fixed inset-4 z-50 flex flex-col' : ''
        }`}
      >
        {/* Unified NexusTV Chrome Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0F131C] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            <span className="text-sm font-bold">{activeChannel.label}</span>
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
              {activeChannel.category} · 官方直连
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setReloadNonce((n) => n + 1)}
              title="重载官方播放器"
              className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setIsTheaterExpanded((v) => !v)}
              title={isTheaterExpanded ? '退出页内放大' : '页内放大'}
              className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            >
              {isTheaterExpanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize className="h-3.5 w-3.5" />
              )}
            </button>
            {isTheaterExpanded && (
              <button
                onClick={() => setIsTheaterExpanded(false)}
                className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-red-500/30"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={toggleFullscreen}
              className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-500"
            >
              全屏
            </button>
            <a
              href={activeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/20"
              title="若内嵌被官网拦截，点此直开官网播放页"
            >
              直开官网
            </a>
          </div>
        </div>

        {/* Embedded Official Live Frame */}
        {hasAndroidBridge() ? (
          <div className="flex aspect-video max-h-[260px] w-full flex-col items-center justify-center gap-3 bg-gradient-to-b from-slate-900 to-black p-6 text-center">
            <div className="text-sm font-semibold text-white">{activeChannel.label}</div>
            <p className="max-w-xs text-xs text-slate-400">
              官网页面禁止被 iframe 嵌套，点击下方按钮或直接点选下方频道卡片，即可以应用内原生高清播放器窗口直接观看。
            </p>
            <button
              onClick={() => openChannel(activeChannel)}
              className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500"
            >
              <Play className="h-4 w-4 fill-current" /> 立即应用内播放
            </button>
          </div>
        ) : (
          <div className={`relative w-full bg-black ${isTheaterExpanded ? 'flex-1' : 'aspect-video max-h-[520px]'}`}>
            <iframe
              key={`${activeChannel.pid}-${reloadNonce}`}
              src={activeUrl}
              title={activeChannel.label}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="no-referrer"
              className="h-full w-full border-0"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F131C] px-4 py-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            应用内直接播放（如纯浏览器因官网 X-Frame-Options 拦截无法内嵌，Tauri 桌面端可原生直连无限制播放）
          </span>
          <span className="tabular-nums">PID: {activeChannel.pid}</span>
        </div>
      </section>

      {/* Filter & Search Bar (Same Operation Logic) */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                category === cat
                  ? 'bg-blue-600 text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索央视 / 卫视 / CGTN..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pr-3 pl-9 text-xs focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Channels Grid: Click to switch inline stream directly */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {list.map((ch) => {
          const isCurrent = ch.pid === activeChannel.pid;
          return (
            <button
              key={ch.pid}
              onClick={() => openChannel(ch)}
              className={`group flex items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                isCurrent
                  ? 'border-blue-500 bg-blue-500/15'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:-translate-y-0.5 hover:border-blue-500/40 hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isCurrent ? 'bg-blue-600 text-white' : 'bg-blue-500/15 text-blue-400'
                  }`}
                >
                  <Radio className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{ch.label}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {ch.category} · {isCurrent ? '正在播放' : '点击直接播放'}
                  </div>
                </div>
              </div>
              <Play
                className={`h-4 w-4 shrink-0 ${
                  isCurrent
                    ? 'fill-blue-400 text-blue-400'
                    : 'text-[var(--text-muted)] group-hover:text-blue-400'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};
