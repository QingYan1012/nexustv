import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Grid2x2,
  Heart,
  Layers,
  List,
  Play,
  Search,
  Tv,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { MergedChannel } from '../types/iptv';
import { formatTimeHM } from '../utils/epgParser';
import { VideoSurface } from '../components/VideoSurface';

export const LiveTvPage: React.FC = () => {
  const getMergedChannels = useAppStore((s) => s.getMergedChannels);
  const getGroups = useAppStore((s) => s.getGroups);
  const getCurrentProgram = useAppStore((s) => s.getCurrentProgram);
  const getProgramsForChannel = useAppStore((s) => s.getProgramsForChannel);
  const liveViewMode = useAppStore((s) => s.liveViewMode);
  const setLiveViewMode = useAppStore((s) => s.setLiveViewMode);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const toggleGroupHidden = useAppStore((s) => s.toggleGroupHidden);
  const playChannel = useAppStore((s) => s.playChannel);
  const switchRoute = useAppStore((s) => s.switchRoute);
  const playerSettings = useAppStore((s) => s.playerSettings);

  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [healthFilter, setHealthFilter] = useState<'all' | 'healthy' | 'uhd' | 'catchup'>('all');
  const [showHiddenGroups, setShowHiddenGroups] = useState(false);
  const [previewChannel, setPreviewChannel] = useState<MergedChannel | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(120);

  const allMerged = getMergedChannels();
  const groups = getGroups();

  const filteredChannels = useMemo(() => {
    const hiddenSet = new Set(groups.filter((g) => g.hidden).map((g) => g.name));
    const q = search.trim().toLowerCase();

    return allMerged.filter((ch) => {
      if (selectedGroup === 'FAV' && !ch.isFavorite) return false;
      if (selectedGroup !== 'ALL' && selectedGroup !== 'FAV' && ch.group !== selectedGroup) {
        return false;
      }
      if (selectedGroup === 'ALL' && !showHiddenGroups && hiddenSet.has(ch.group)) {
        return false;
      }
      if (healthFilter === 'healthy' && ch.primary.health === 'offline') return false;
      if (
        healthFilter === 'uhd' &&
        !ch.qualities.some((qual) => ['8K', '4K', 'UHD', '2160P', '1080P', 'FHD'].includes(qual))
      ) {
        return false;
      }
      if (healthFilter === 'catchup' && (!ch.primary.catchup || ch.primary.catchup === 'none')) {
        return false;
      }
      if (q) {
        const prog = getCurrentProgram(ch.primary);
        return (
          ch.displayName.toLowerCase().includes(q) ||
          ch.group.toLowerCase().includes(q) ||
          (prog?.title.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [allMerged, groups, selectedGroup, search, healthFilter, showHiddenGroups, getCurrentProgram]);

  const activePreview = previewChannel ?? filteredChannels[0] ?? null;
  const visibleChannels = filteredChannels.slice(0, visibleLimit);
  const activePreviewPrograms = activePreview
    ? getProgramsForChannel(activePreview.primary).slice(0, 5)
    : [];

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden lg:flex-row">
      {/* Left Column: TiviMate / IPTVnator Group Sidebar */}
      <aside className="w-full shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 lg:w-60 lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="mb-2 flex items-center justify-between px-2">
          <span className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            频道分组
          </span>
          <button
            onClick={() => setShowHiddenGroups(!showHiddenGroups)}
            title="显示/隐藏已屏蔽分组"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {showHiddenGroups ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          <button
            onClick={() => setSelectedGroup('ALL')}
            className={`flex shrink-0 items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
              selectedGroup === 'ALL'
                ? 'bg-blue-500/15 text-blue-400'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <span>全部频道</span>
            <span className="tabular-nums opacity-70">{allMerged.length}</span>
          </button>

          <button
            onClick={() => setSelectedGroup('FAV')}
            className={`flex shrink-0 items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
              selectedGroup === 'FAV'
                ? 'bg-rose-500/15 text-rose-400'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5" /> 我的收藏
            </span>
            <span className="tabular-nums opacity-70">
              {allMerged.filter((m) => m.isFavorite).length}
            </span>
          </button>

          <div className="my-1 hidden border-t border-[var(--border-subtle)] lg:block" />

          {groups
            .filter((g) => showHiddenGroups || !g.hidden)
            .map((g) => (
              <div
                key={g.name}
                className={`group flex shrink-0 items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
                  selectedGroup === g.name
                    ? 'bg-blue-500/15 text-blue-400'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                } ${g.hidden ? 'opacity-50' : ''}`}
              >
                <button
                  onClick={() => setSelectedGroup(g.name)}
                  className="flex flex-1 items-center justify-between text-left"
                >
                  <span className="truncate pr-2">{g.name}</span>
                  <span className="tabular-nums opacity-70">{g.count}</span>
                </button>
                <button
                  onClick={() => toggleGroupHidden(g.name)}
                  title={g.hidden ? '取消隐藏分组' : '隐藏此分组 (TiviMate)'}
                  className="ml-1 hidden rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] lg:group-hover:inline-flex"
                >
                  {g.hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                </button>
              </div>
            ))}
        </div>
      </aside>

      {/* Center Column: Channel List / APTV Preview Grid / StreamTV Merged */}
      <section className="flex min-w-0 flex-1 flex-col overflow-hidden p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="过滤当前分组频道或节目..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[11px]">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'healthy', label: '过滤失效' },
                  { id: 'uhd', label: '4K/1080P' },
                  { id: 'catchup', label: '支持回看' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setHealthFilter(f.id)}
                  className={`rounded-lg px-2 py-1 font-medium ${
                    healthFilter === f.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            <button
              onClick={() => setLiveViewMode('merged')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                liveViewMode === 'merged'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> 同名合并
            </button>
            <button
              onClick={() => setLiveViewMode('grid')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                liveViewMode === 'grid'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" /> 预览网格
            </button>
            <button
              onClick={() => setLiveViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                liveViewMode === 'list'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List className="h-3.5 w-3.5" /> 紧凑列表
            </button>
          </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pr-1">
          {liveViewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleChannels.map((ch) => {
                const prog = getCurrentProgram(ch.primary);
                return (
                  <div
                    key={ch.key}
                    onClick={() => setPreviewChannel(ch)}
                    onDoubleClick={() => playChannel(ch)}
                    className={`group cursor-pointer overflow-hidden rounded-2xl border transition ${
                      activePreview?.key === ch.key
                        ? 'border-blue-500/60 bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-blue-500/35'
                    }`}
                  >
                    <div className="relative aspect-video bg-slate-900">
                      {ch.primary.previewImage ? (
                        <img
                          src={ch.primary.previewImage}
                          alt={ch.displayName}
                          className="h-full w-full object-cover opacity-85"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Tv className="h-7 w-7 text-slate-600" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          playChannel(ch);
                        }}
                        className="absolute right-2.5 bottom-2.5 rounded-full bg-blue-600 p-2 text-white shadow-lg transition hover:bg-blue-500"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </button>
                      <div className="absolute bottom-2.5 left-3 right-12 truncate text-sm font-semibold text-white">
                        {playerSettings.showChannelNumbers && ch.primary.channelNumber
                          ? `${ch.primary.channelNumber}. `
                          : ''}
                        {ch.displayName}
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="truncate text-[var(--text-secondary)]">
                        {prog ? prog.title : ch.group}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {ch.routes.length > 1 && (
                          <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-400">
                            {ch.routes.length} 路
                          </span>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(ch.key);
                          }}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              ch.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-[var(--text-muted)]'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {visibleChannels.map((ch) => {
                const prog = getCurrentProgram(ch.primary);
                const selected = activePreview?.key === ch.key;
                const pct = prog
                  ? Math.min(100, Math.max(4, ((Date.now() - prog.start) / (prog.end - prog.start)) * 100))
                  : 0;

                return (
                  <div
                    key={ch.key}
                    onClick={() => setPreviewChannel(ch)}
                    onDoubleClick={() => playChannel(ch)}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition ${
                      selected
                        ? 'border-blue-500/50 bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-xs font-bold text-blue-400">
                        {playerSettings.showChannelNumbers && ch.primary.channelNumber
                          ? ch.primary.channelNumber
                          : ch.displayName.slice(0, 2)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              ch.primary.health === 'healthy'
                                ? 'bg-emerald-400'
                                : ch.primary.health === 'degraded'
                                  ? 'bg-amber-400'
                                  : 'bg-slate-500'
                            }`}
                          />
                          <span className="truncate text-sm font-semibold">
                            {ch.displayName}
                          </span>
                          {ch.qualities.slice(0, 2).map((q) => (
                            <span
                              key={q}
                              className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-semibold text-cyan-400"
                            >
                              {q}
                            </span>
                          ))}
                          {liveViewMode === 'merged' && ch.routes.length > 1 && (
                            <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
                              {ch.routes.length} 路聚合
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span className="truncate">
                            {prog ? `${formatTimeHM(prog.start)} ${prog.title}` : ch.group}
                          </span>
                          {prog && (
                            <div className="hidden h-1 w-24 overflow-hidden rounded-full bg-[var(--bg-canvas)] sm:block">
                              <div className="h-full bg-blue-500" style={{ width: `${pct}%` }} />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(ch.key);
                        }}
                        className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            ch.isFavorite ? 'fill-rose-500 text-rose-500' : ''
                          }`}
                        />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          playChannel(ch);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" /> 播放
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {filteredChannels.length > visibleLimit && (
            <div className="mt-4 flex justify-center pb-2">
              <button
                onClick={() => setVisibleLimit((n) => n + 120)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-2 text-xs font-semibold text-blue-400 hover:bg-[var(--bg-elevated)]"
              >
                加载更多频道（当前显示 {visibleChannels.length} / {filteredChannels.length}）
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Right Column: IPTVnator Inline Preview + StreamTV Multi-Route Switcher + Today EPG */}
      {activePreview && (
        <aside className="hidden w-80 shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 xl:flex overflow-y-auto">
          <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black">
            <div className="relative aspect-video">
              <VideoSurface url={activePreview.primary.url} muted playing />
              <button
                onClick={() => playChannel(activePreview)}
                className="absolute right-2.5 bottom-2.5 rounded-xl bg-blue-600/90 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur hover:bg-blue-500"
              >
                全屏观看
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-1">
            <h3 className="text-base font-bold">{activePreview.displayName}</h3>
            <p className="text-xs text-[var(--text-muted)]">{activePreview.group}</p>
          </div>

          {/* Multi-route selection (StreamTV) */}
          <div className="mt-5">
            <div className="mb-2 text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              可用线路 ({activePreview.routes.length})
            </div>
            <div className="space-y-1.5">
              {activePreview.routes.map((route, idx) => {
                const isPrimary = route.id === activePreview.primary.id;
                return (
                  <button
                    key={route.id}
                    onClick={() => {
                      switchRoute(activePreview.key, route);
                      playChannel(activePreview, route);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      isPrimary
                        ? 'border-blue-500/50 bg-blue-500/10 text-blue-400'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-blue-500/30'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-medium">
                        <span>线路 {idx + 1}</span>
                        {route.quality && (
                          <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px]">
                            {route.quality}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] opacity-75">{route.sourceName}</div>
                    </div>
                    {isPrimary && <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upcoming EPG */}
          <div className="mt-5">
            <div className="mb-2 text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              今日节目单
            </div>
            <div className="space-y-2">
              {activePreviewPrograms.length === 0 ? (
                <div className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-muted)]">
                  暂无 XMLTV 节目数据
                </div>
              ) : (
                activePreviewPrograms.map((p) => {
                  const now = Date.now();
                  const isLive = p.start <= now && p.end > now;
                  return (
                    <div
                      key={p.id}
                      onClick={() =>
                        p.hasCatchup
                          ? playChannel(activePreview, activePreview.primary, p)
                          : isLive && playChannel(activePreview)
                      }
                      className={`cursor-pointer rounded-xl border p-2.5 text-xs transition ${
                        isLive
                          ? 'border-blue-500/40 bg-blue-500/10'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/30'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>
                          {formatTimeHM(p.start)} - {formatTimeHM(p.end)}
                        </span>
                        {isLive && <span className="font-semibold text-red-400">正在播出</span>}
                        {p.hasCatchup && <span className="text-cyan-400">↺ 回看</span>}
                      </div>
                      <div className="mt-1 font-medium text-[var(--text-primary)]">{p.title}</div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
