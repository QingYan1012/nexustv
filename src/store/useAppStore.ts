import { create } from 'zustand';
import { clampNum, isTvUserAgent, isValidPinFormat, LIMITS } from '../contracts';
import { DEFAULT_CLEANER_RULES, DEMO_CHANNELS, DEMO_EPG, DEMO_SOURCES } from '../data/demoData';
import { DEFAULT_INDEX_PAGES_TEXT, EPG_PRESETS, mergeRepoStatusIntoPresets, STREAMTV_STATUS_URL } from '../data/presets';
import type {
  ChannelRoute, EpgProgram, GlobalHeadersConfig, LiveViewMode, MergedChannel,
  NameCleanerRule, NavTab, NetworkRegion, PlayerSettings, PlaylistSource,
  ScriptServiceItem, ThemeMode, WatchHistoryItem,
} from '../types/iptv';
import { mergeChannels, normalizeStreamUrl } from '../utils/channelMerge';
import { buildCatchupUrl, buildEpgIndex, findActiveProgram, lookupChannelPrograms, mergeEpgPrograms, parseXmltv, type EpgIndex } from '../utils/epgParser';
import { idbClear, idbGet, idbSet, packChannelsCompact, packEpgCompact, unpackChannelsCompact, unpackEpgCompact } from '../utils/idbStorage';
import { extractPlaylistLinksFromHtml } from '../utils/indexExtractor';
import { parseM3U } from '../utils/m3uParser';
import { buildRegionMirrors, isRouteCompatibleWithRegion, resolveEffectiveRegion } from '../utils/networkEnv';
import { fetchNativeOrWeb, isDevServerProxyAvailable, isTauriRuntime, probeUrlsBatchUnified, startScriptServiceNative, stopScriptServiceNative } from '../utils/tauriBridge';

const STORAGE_KEY = 'nexustv_state_v3';
const DEFAULT_FAVORITES = ['cctv-1', 'cctv-5', 'cgtn_doc', '4khdr超高清测试台'];
const DEFAULT_HEADERS: GlobalHeadersConfig = { userAgent: '', customHeaders: '' };
const DEFAULT_SETTINGS: PlayerSettings = {
  osdTimeoutSec: 5, osdOpacity: 0.78, showChannelNumbers: true, showGuidePreview: true,
  enableLiveCardPreview: true, playbackSpeed: 1.0, volume: 0.8, muted: false, retryDelaySec: 5, maxRetriesPerRoute: 3,
};
const DEFAULT_SERVICES: ScriptServiceItem[] = [
  { id: 'svc-demo-proxy', name: '本地 IPTV 聚合代理服务', command: 'python', args: '-m http.server 35455', port: 35455, lanEnabled: false, running: false, playlistEndpoint: '/live.m3u' },
];
const PERSIST_KEYS = [
  'theme', 'tvMode', 'sidebarCompact', 'liveViewMode', 'sources', 'favorites', 'hiddenGroups',
  'preferredRouteByKey', 'cleanerRules', 'history', 'playerSettings', 'globalHeaders',
  'scriptServices', 'pinHash', 'pinSalt', 'networkRegion', 'verifyOnImport', 'pruneOfflineOnImport', 'indexPagesText', 'epgUpdatedAt',
] as const;

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function loadPersisted(): Record<string, unknown> {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, unknown>; } catch { return {}; }
}

function memoDeps<T>(compute: () => T, getDeps: () => unknown[]): () => T {
  let prev: unknown[] | null = null;
  let val!: T;
  return () => {
    const next = getDeps();
    if (!prev || next.some((d, i) => d !== prev![i])) { prev = next; val = compute(); }
    return val;
  };
}

export interface AppStateData {
  activeTab: NavTab; theme: ThemeMode; tvMode: boolean; sidebarCompact: boolean; liveViewMode: LiveViewMode;
  commandPaletteOpen: boolean; sources: PlaylistSource[]; channels: ChannelRoute[]; epgIndex: EpgIndex;
  favorites: string[]; hiddenGroups: string[]; preferredRouteByKey: Record<string, string>;
  cleanerRules: NameCleanerRule[]; history: WatchHistoryItem[]; playerSettings: PlayerSettings;
  globalHeaders: GlobalHeadersConfig; scriptServices: ScriptServiceItem[]; pinHash?: string; pinSalt?: string;
  pinLocked: boolean; pinLockoutUntil: number; activeChannelKey: string | null; activeRoute: ChannelRoute | null;
  activeCatchupProgram: EpgProgram | null; activePlayUrl: string | null; isFullscreenPlayer: boolean;
  isPlaying: boolean; probing: boolean; probeProgress: { done: number; total: number };
  networkRegion: NetworkRegion; detectedRegion: 'cn' | 'overseas'; verifyOnImport: boolean;
  pruneOfflineOnImport: boolean; importVerifyStatus: string | null; indexPagesText: string;
  epgUpdatedAt?: number; syncingAll: boolean; officialPid: string; officialFullscreen: boolean;
  discoverProgress: { running: boolean; stage: string; done: number; total: number; foundPlaylists: number; aliveRoutes: number } | null;
}

export interface AppStore extends AppStateData {
  getEnabledChannels: () => ChannelRoute[]; getMergedChannels: () => MergedChannel[];
  getGroups: () => { name: string; count: number; hidden: boolean }[]; getEpgIndex: () => EpgIndex;
  getCurrentProgram: (ch: ChannelRoute) => EpgProgram | undefined; getProgramsForChannel: (ch: ChannelRoute) => EpgProgram[];
  setActiveTab: (tab: NavTab) => void; openOfficialChannel: (pid: string, fullscreen?: boolean) => void; setOfficialFullscreen: (full: boolean) => void; setTheme: (theme: ThemeMode) => void; toggleTvMode: () => void; toggleSidebarCompact: () => void;
  setLiveViewMode: (mode: LiveViewMode) => void; setCommandPaletteOpen: (open: boolean) => void; setNetworkRegion: (r: NetworkRegion) => void;
  setVerifyOnImport: (v: boolean) => void; setPruneOfflineOnImport: (v: boolean) => void; setIndexPagesText: (t: string) => void;
  setSourceRefreshHours: (id: string, h: number) => void; detectNetworkRegion: () => Promise<void>;
  runDueSilentRefreshes: () => Promise<void>; syncAllSourcesAndEpg: () => Promise<{ channels: number; epg: number }>; autoDiscoverOpenSources: () => Promise<void>;
  playChannel: (merged: MergedChannel, route?: ChannelRoute, catchup?: EpgProgram, fullscreen?: boolean) => void;
  switchRoute: (channelKey: string, route: ChannelRoute) => void; cycleRoute: (step?: 1 | -1) => ChannelRoute | null;
  autoFailoverRoute: () => boolean; stopPlayback: () => void;
  setFullscreenPlayer: (full: boolean) => void; setIsPlaying: (playing: boolean) => void; zapChannel: (dir: 'next' | 'prev') => void;
  toggleFavorite: (key: string) => void; toggleGroupHidden: (group: string) => void; toggleSourceEnabled: (id: string) => void; removeSource: (id: string) => void;
  addM3uSource: (p: { name: string; url?: string; rawContent?: string; epgUrl?: string }) => Promise<void>;
  addXtreamSource: (p: { name: string; host: string; username: string; password: string }) => Promise<void>;
  refreshSource: (id: string) => Promise<void>; refreshEpgFromUrl: (url: string) => Promise<number>; oneClickRefreshEpg: () => Promise<number>;
  hydrateLargeData: () => Promise<void>; runHealthProbe: (limit?: number) => Promise<void>; importSelectedIndexChannels: (chs: ChannelRoute[]) => void;
  updateGlobalHeaders: (patch: Partial<GlobalHeadersConfig>) => void;
  addCleanerRule: (r: Omit<NameCleanerRule, 'id'>) => void; toggleCleanerRule: (id: string) => void; removeCleanerRule: (id: string) => void;
  updatePlayerSettings: (patch: Partial<PlayerSettings>) => void;
  addScriptService: (svc: Omit<ScriptServiceItem, 'id' | 'running'>) => void; toggleScriptService: (id: string) => Promise<void>; removeScriptService: (id: string) => Promise<void>;
  setPinLock: (pin: string) => Promise<void>; clearPinLock: () => void; lockApp: () => void; unlockWithPin: (pin: string) => Promise<boolean>;
  exportBackupJson: () => string; importBackupJson: (json: string) => void; resetDemoData: () => void;
}

const init = loadPersisted() as Partial<AppStateData>;
const DEMO_EPG_INDEX = buildEpgIndex(DEMO_EPG);

export const useAppStore = create<AppStore>((set, get) => {
  let timer: number | null = null;
  let savedChRef: ChannelRoute[] | null = init.channels ?? null;
  let pinFails = 0;

  const persistNow = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      const s = get();
      if (s.channels !== savedChRef) {
        savedChRef = s.channels;
        void packChannelsCompact(s.channels).then((blob) => idbSet('channels_gz', blob));
      }
      const snap = Object.fromEntries(PERSIST_KEYS.map((k) => [k, s[k]]));
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(snap)); } catch { /* quota */ }
    }, 350);
  };

  const fetchMirrored = async (url: string): Promise<string> => {
    const region = resolveEffectiveRegion(get().networkRegion, get().detectedRegion);
    const ua = get().globalHeaders.userAgent || undefined;
    let lastErr: unknown;
    for (const c of buildRegionMirrors(url, region)) {
      try { return await fetchNativeOrWeb(c, ua); } catch (e) { lastErr = e; }
    }
    throw lastErr ?? new Error('无法拉取远程订阅');
  };

  const verifyRoutes = async (raw: ChannelRoute[], label: string, maxVerify = LIMITS.MAX_VERIFY_ON_IMPORT): Promise<ChannelRoute[]> => {
    const { networkRegion, detectedRegion, verifyOnImport, pruneOfflineOnImport, globalHeaders } = get();
    const region = resolveEffectiveRegion(networkRegion, detectedRegion);
    const compat = pruneOfflineOnImport ? raw.filter((c) => isRouteCompatibleWithRegion(c.url, region)) : raw;
    if (!verifyOnImport || !compat.length) return compat;
    const head = Math.min(compat.length, maxVerify);
    set({ importVerifyStatus: `${label} 批量测活 (0/${head})...` });
    const outcomes = await probeUrlsBatchUnified(compat.slice(0, head).map((r) => r.url), globalHeaders.userAgent || 'NexusTV/0.3.0', LIMITS.PROBE_CONCURRENCY);
    const updated = compat.map((r, i) => {
      const o = i < head ? outcomes[i] : undefined;
      return !o || o.skipped ? r : { ...r, health: (o.ok ? (o.latencyMs < 900 ? 'healthy' : 'degraded') : 'offline') as ChannelRoute['health'], latencyMs: o.latencyMs };
    });
    set({ importVerifyStatus: null });
    const pruned = pruneOfflineOnImport ? updated.filter((r) => r.health !== 'offline') : updated;
    return pruned.length ? pruned : updated;
  };

  const syncM3uContent = async (id: string, title: string, content: string, epgHint?: string, urlHint?: string) => {
    const parsed = parseM3U(content, id, title);
    if (!parsed.channels.length) throw new Error('未解析到有效频道，请检查 M3U/TXT 格式');
    const preVerified = Boolean(urlHint && /QingYan1012\/streamtv-sources/i.test(urlHint));
    const region = resolveEffectiveRegion(get().networkRegion, get().detectedRegion);
    const finalCh = preVerified
      ? (get().pruneOfflineOnImport ? parsed.channels.filter((c) => isRouteCompatibleWithRegion(c.url, region)) : parsed.channels)
      : await verifyRoutes(parsed.channels, `「${title}」`);
    const finalEpg = epgHint?.trim() || parsed.epgUrl;
    set((s) => ({
      sources: s.sources.map((x) => (x.id === id ? { ...x, epgUrl: x.epgUrl || finalEpg, channelCount: (finalCh.length || parsed.channels.length), lastUpdated: Date.now(), status: 'ready', errorMessage: undefined } : x)),
      channels: [...s.channels.filter((c) => c.sourceId !== id), ...(finalCh.length ? finalCh : parsed.channels)],
    }));
    persistNow();
    return finalEpg;
  };

  const getEnabledChannels = memoDeps(() => {
    const ids = new Set(get().sources.filter((s) => s.enabled).map((s) => s.id));
    return get().channels.filter((c) => ids.has(c.sourceId));
  }, () => [get().sources, get().channels]);

  const getMergedChannels = memoDeps(
    () => mergeChannels(getEnabledChannels(), new Set(get().favorites), get().preferredRouteByKey, get().cleanerRules),
    () => [getEnabledChannels(), get().favorites, get().preferredRouteByKey, get().cleanerRules],
  );

  const getGroups = memoDeps(() => {
    const hidden = new Set(get().hiddenGroups);
    const counts = new Map<string, number>();
    for (const m of getMergedChannels()) counts.set(m.group, (counts.get(m.group) ?? 0) + 1);
    return Array.from(counts, ([name, count]) => ({ name, count, hidden: hidden.has(name) }));
  }, () => [getMergedChannels(), get().hiddenGroups]);

  const autoTv = typeof window !== 'undefined' && (Boolean((window as { NexusAndroid?: { isTvDevice?: () => boolean } }).NexusAndroid?.isTvDevice?.()) || isTvUserAgent(navigator.userAgent));

  return {
    activeTab: 'live', theme: init.theme ?? 'dark', tvMode: init.tvMode ?? autoTv,
    sidebarCompact: init.sidebarCompact ?? false, liveViewMode: init.liveViewMode ?? 'merged',
    commandPaletteOpen: false, sources: init.sources ?? DEMO_SOURCES,
    channels: init.channels ?? DEMO_CHANNELS, epgIndex: DEMO_EPG_INDEX,
    favorites: init.favorites ?? DEFAULT_FAVORITES, hiddenGroups: init.hiddenGroups ?? [],
    preferredRouteByKey: init.preferredRouteByKey ?? {}, cleanerRules: init.cleanerRules ?? DEFAULT_CLEANER_RULES,
    history: init.history ?? [], playerSettings: { ...DEFAULT_SETTINGS, ...(init.playerSettings ?? {}) },
    globalHeaders: { ...DEFAULT_HEADERS, ...(init.globalHeaders ?? {}) },
    scriptServices: init.scriptServices ?? DEFAULT_SERVICES, pinHash: init.pinHash, pinSalt: init.pinSalt,
    pinLocked: Boolean(init.pinHash), pinLockoutUntil: 0,
    activeChannelKey: null, activeRoute: null, activeCatchupProgram: null, activePlayUrl: null,
    isFullscreenPlayer: false, isPlaying: false, probing: false, probeProgress: { done: 0, total: 0 },
    networkRegion: init.networkRegion ?? 'auto', detectedRegion: 'cn',
    verifyOnImport: init.verifyOnImport ?? true, pruneOfflineOnImport: init.pruneOfflineOnImport ?? true,
    importVerifyStatus: null, indexPagesText: init.indexPagesText ?? DEFAULT_INDEX_PAGES_TEXT,
    epgUpdatedAt: init.epgUpdatedAt ?? 0, syncingAll: false, officialPid: '600001859', officialFullscreen: false, discoverProgress: null,

    getEnabledChannels, getMergedChannels, getGroups,
    getEpgIndex: () => get().epgIndex,
    getCurrentProgram: (ch) => findActiveProgram(get().epgIndex, ch),
    getProgramsForChannel: (ch) => lookupChannelPrograms(get().epgIndex, ch),

    setActiveTab: (activeTab) => set((s) => ({ activeTab, officialFullscreen: activeTab === 'official' ? s.officialFullscreen : false })),
    openOfficialChannel: (officialPid, fullscreen = false) => set({ officialPid, officialFullscreen: fullscreen, activeTab: 'official', isFullscreenPlayer: false, activePlayUrl: null, isPlaying: false }),
    setOfficialFullscreen: (officialFullscreen) => set({ officialFullscreen }),
    setTheme: (theme) => { set({ theme }); persistNow(); },
    toggleTvMode: () => { set((s) => ({ tvMode: !s.tvMode })); persistNow(); },
    toggleSidebarCompact: () => { set((s) => ({ sidebarCompact: !s.sidebarCompact })); persistNow(); },
    setLiveViewMode: (liveViewMode) => { set({ liveViewMode }); persistNow(); },
    setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
    setNetworkRegion: (networkRegion) => { set({ networkRegion }); persistNow(); },
    setVerifyOnImport: (verifyOnImport) => { set({ verifyOnImport }); persistNow(); },
    setPruneOfflineOnImport: (pruneOfflineOnImport) => { set({ pruneOfflineOnImport }); persistNow(); },
    setIndexPagesText: (indexPagesText) => { set({ indexPagesText }); persistNow(); },
    setSourceRefreshHours: (id, h) => { set((s) => ({ sources: s.sources.map((x) => (x.id === id ? { ...x, autoRefreshHours: clampNum(h, 0, 168, 6) } : x)) })); persistNow(); },

    detectNetworkRegion: async () => {
      try {
        if (isDevServerProxyAvailable()) {
          const r = await fetch('/api/net-env');
          if (r.ok) { set({ detectedRegion: ((await r.json()) as { region: 'cn' | 'overseas' }).region }); return; }
        }
        if (isTauriRuntime()) {
          const [res] = await probeUrlsBatchUnified(['https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/README.md'], 'NexusTV/0.3.0', 1);
          set({ detectedRegion: res?.ok && res.latencyMs < 900 ? 'overseas' : 'cn' });
          return;
        }
        set({ detectedRegion: /Shanghai|Chongqing|Harbin|Urumqi/i.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '') ? 'cn' : 'overseas' });
      } catch { /* ignore */ }
    },

    runDueSilentRefreshes: async () => {
      const now = Date.now();
      let refreshedAny = false;
      for (const src of get().sources) {
        const isBootDemo = src.id.startsWith('src-demo-') && src.channelCount <= 20;
        const isDue = src.autoRefreshHours > 0 && now - (src.lastUpdated ?? 0) >= src.autoRefreshHours * 3600_000;
        if (src.enabled && src.url && src.status !== 'syncing' && (isBootDemo || isDue)) {
          try { await get().refreshSource(src.id); refreshedAny = true; } catch { /* next tick */ }
        }
      }
      if (get().epgIndex.size <= 100 || now - (get().epgUpdatedAt ?? 0) >= 6 * 3600_000) {
        try { await get().oneClickRefreshEpg(); } catch { /* next tick */ }
      }
      if (refreshedAny) void get().runHealthProbe(60);
    },

    syncAllSourcesAndEpg: async () => {
      if (get().syncingAll) return { channels: getMergedChannels().length, epg: get().epgIndex.size };
      set({ syncingAll: true });
      try {
        await Promise.allSettled(get().sources.filter((s) => s.enabled && s.url).map((s) => get().refreshSource(s.id)));
        await get().oneClickRefreshEpg().catch(() => 0);
        void get().runHealthProbe(80);
        return { channels: getMergedChannels().length, epg: get().epgIndex.size };
      } finally { set({ syncingAll: false }); }
    },

    autoDiscoverOpenSources: async () => {
      if (get().discoverProgress?.running) return;
      const region = resolveEffectiveRegion(get().networkRegion, get().detectedRegion);
      const seeds = get().indexPagesText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && /^https?:\/\//i.test(l));
      if (!seeds.length) return;
      set({ discoverProgress: { running: true, stage: '扫描开放索引...', done: 0, total: seeds.length, foundPlaylists: 0, aliveRoutes: 0 } });
      const playlistUrls = new Set<string>();
      const preFetched = new Map<string, string>();
      let scanned = 0;

      await Promise.allSettled(seeds.map(async (seed) => {
        try {
          const text = await fetchMirrored(seed);
          if (text.trimStart().startsWith('<')) extractPlaylistLinksFromHtml(text, seed).slice(0, 8).forEach((u) => playlistUrls.add(u));
          else { playlistUrls.add(seed); preFetched.set(seed, text); }
        } finally {
          scanned++;
          set((s) => (s.discoverProgress ? { discoverProgress: { ...s.discoverProgress, done: scanned, foundPlaylists: playlistUrls.size } } : {}));
        }
      }));

      const [srcId, srcName] = ['src-auto-discovered', '全网自动历寻精选库'];
      const seen = new Set(get().channels.filter((c) => c.sourceId !== srcId).map((c) => normalizeStreamUrl(c.url)));
      const candidates: ChannelRoute[] = [];
      await Promise.allSettled(Array.from(playlistUrls).map(async (u) => {
        for (const ch of parseM3U(preFetched.get(u) ?? (await fetchMirrored(u)), srcId, srcName).channels) {
          const norm = normalizeStreamUrl(ch.url);
          if (isRouteCompatibleWithRegion(ch.url, region) && !seen.has(norm)) {
            seen.add(norm);
            candidates.push({ ...ch, id: `${srcId}-${candidates.length + 1}` });
          }
        }
      }));

      const slice = candidates.slice(0, LIMITS.MAX_VERIFY_ON_IMPORT);
      const alive = (await verifyRoutes(slice, '自动历寻')).filter((r) => r.health !== 'offline');
      if (alive.length > 0) {
        const meta: PlaylistSource = { id: srcId, name: srcName, type: 'm3u_file', enabled: true, autoRefreshHours: 12, lastUpdated: Date.now(), channelCount: alive.length, status: 'ready' };
        set((s) => ({ sources: s.sources.some((x) => x.id === srcId) ? s.sources.map((x) => (x.id === srcId ? meta : x)) : [meta, ...s.sources], channels: [...s.channels.filter((c) => c.sourceId !== srcId), ...alive] }));
        persistNow();
      }
      set({ discoverProgress: { running: false, stage: `完成：入库 ${alive.length} 条可用线路`, done: slice.length, total: slice.length, foundPlaylists: playlistUrls.size, aliveRoutes: alive.length } });
    },

    playChannel: (merged, route, catchup, fullscreen = true) => {
      const chosen = route ?? merged.primary;
      const entry: WatchHistoryItem = { channelKey: merged.key, channelName: merged.displayName, logo: merged.logoCandidates[0], group: merged.group, routeId: chosen.id, watchedAt: Date.now(), programTitle: catchup?.title ?? get().getCurrentProgram(chosen)?.title };
      set((s) => ({
        activeChannelKey: merged.key, activeRoute: chosen, activeCatchupProgram: catchup ?? null,
        activePlayUrl: catchup ? buildCatchupUrl(chosen, catchup) : chosen.url, isFullscreenPlayer: fullscreen, isPlaying: true,
        history: [entry, ...s.history.filter((h) => h.channelKey !== merged.key)].slice(0, LIMITS.MAX_HISTORY_ITEMS),
      }));
      persistNow();
    },

    switchRoute: (key, route) => {
      const cu = get().activeCatchupProgram;
      set((s) => ({ activeRoute: route, activePlayUrl: cu ? buildCatchupUrl(route, cu) : route.url, isPlaying: true, preferredRouteByKey: { ...s.preferredRouteByKey, [key]: route.id } }));
      persistNow();
    },

    cycleRoute: (step = 1) => {
      const { activeChannelKey, activeRoute } = get();
      const merged = activeChannelKey ? getMergedChannels().find((m) => m.key === activeChannelKey) : undefined;
      if (!merged || !activeRoute || merged.routes.length <= 1) return null;
      const idx = merged.routes.findIndex((r) => r.id === activeRoute.id);
      const next = merged.routes[((idx === -1 ? 0 : idx) + step + merged.routes.length) % merged.routes.length];
      get().switchRoute(merged.key, next);
      return next;
    },

    autoFailoverRoute: () => {
      const { activeChannelKey, activeRoute } = get();
      const merged = activeChannelKey ? getMergedChannels().find((m) => m.key === activeChannelKey) : undefined;
      if (!merged || !activeRoute || merged.routes.length <= 1) return false;
      const next = merged.routes[(merged.routes.findIndex((r) => r.id === activeRoute.id) + 1) % merged.routes.length];
      if (!next || next.id === activeRoute.id) return false;
      set((s) => ({ channels: s.channels.map((c) => (c.id === activeRoute.id ? { ...c, health: 'offline' } : c)), activeRoute: next, activePlayUrl: next.url, isPlaying: true }));
      return true;
    },

    stopPlayback: () => set({ activeChannelKey: null, activeRoute: null, activeCatchupProgram: null, activePlayUrl: null, isFullscreenPlayer: false, isPlaying: false }),
    setFullscreenPlayer: (isFullscreenPlayer) => set({ isFullscreenPlayer }),
    setIsPlaying: (isPlaying) => set({ isPlaying }),

    zapChannel: (dir) => {
      const m = getMergedChannels();
      if (!m.length) return;
      const cur = m.findIndex((x) => x.key === get().activeChannelKey);
      get().playChannel(m[cur === -1 ? 0 : (cur + (dir === 'next' ? 1 : -1) + m.length) % m.length]);
    },

    toggleFavorite: (k) => { set((s) => ({ favorites: s.favorites.includes(k) ? s.favorites.filter((x) => x !== k) : [...s.favorites, k] })); persistNow(); },
    toggleGroupHidden: (g) => { set((s) => ({ hiddenGroups: s.hiddenGroups.includes(g) ? s.hiddenGroups.filter((x) => x !== g) : [...s.hiddenGroups, g] })); persistNow(); },
    toggleSourceEnabled: (id) => { set((s) => ({ sources: s.sources.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)) })); persistNow(); },
    removeSource: (id) => { set((s) => ({ sources: s.sources.filter((x) => x.id !== id), channels: s.channels.filter((c) => c.sourceId !== id) })); persistNow(); },

    addM3uSource: async ({ name, url, rawContent, epgUrl }) => {
      const trimmedUrl = url?.trim();
      const existing = trimmedUrl ? get().sources.find((x) => x.url === trimmedUrl) : undefined;
      const id = existing?.id ?? `src-${Date.now()}`;
      const title = name.trim() || existing?.name || '自定义 M3U 订阅源';
      set((s) => ({
        sources: existing
          ? s.sources.map((x) => (x.id === id ? { ...x, name: title, status: 'syncing', errorMessage: undefined } : x))
          : [{ id, name: title, type: rawContent ? 'm3u_file' : 'm3u_url', url: trimmedUrl, epgUrl: epgUrl?.trim(), enabled: true, autoRefreshHours: 6, channelCount: 0, status: 'syncing' }, ...s.sources],
      }));
      try {
        const finalEpg = await syncM3uContent(id, title, rawContent ?? (trimmedUrl ? await fetchMirrored(trimmedUrl) : ''), epgUrl, trimmedUrl);
        if (finalEpg) void get().refreshEpgFromUrl(finalEpg).catch(() => 0);
      } catch (err) {
        set((s) => ({ importVerifyStatus: null, sources: s.sources.map((x) => (x.id === id ? { ...x, status: 'error', errorMessage: err instanceof Error ? err.message : '同步失败' } : x)) }));
        persistNow();
        throw err;
      }
    },

    addXtreamSource: async ({ name, host, username, password }) => {
      const [cleanHost, id, title] = [host.replace(/\/+$/g, ''), `xt-${Date.now()}`, name.trim() || 'Xtream 服务'];
      set((s) => ({ sources: [{ id, name: title, type: 'xtream', xtreamHost: cleanHost, xtreamUsername: username, xtreamPassword: password, enabled: true, autoRefreshHours: 12, channelCount: 0, status: 'syncing' }, ...s.sources] }));
      try {
        const base = `${cleanHost}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
        const [catsTxt, stTxt] = await Promise.all([fetchNativeOrWeb(`${base}&action=get_live_categories`), fetchNativeOrWeb(`${base}&action=get_live_streams`)]);
        const catMap = new Map((JSON.parse(catsTxt) as Array<{ category_id: string; category_name: string }>).map((c) => [String(c.category_id), c.category_name]));
        const streams = JSON.parse(stTxt) as Array<{ stream_id: number; num?: number; name: string; stream_icon?: string; epg_channel_id?: string; category_id?: string; tv_archive?: number; tv_archive_duration?: number }>;
        const routes: ChannelRoute[] = streams.map((st, i) => ({
          id: `${id}-xt-${st.stream_id ?? i}`, sourceId: id, sourceName: title, name: st.name || `频道 ${i + 1}`,
          url: `${cleanHost}/live/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${st.stream_id}.m3u8`,
          tvgId: st.epg_channel_id || undefined, logo: st.stream_icon || undefined,
          group: (st.category_id && catMap.get(String(st.category_id))) || 'Xtream 直播',
          channelNumber: st.num, catchup: st.tv_archive === 1 ? 'default' : undefined, catchupDays: st.tv_archive_duration, health: 'unknown',
        }));
        set((s) => ({ sources: s.sources.map((x) => (x.id === id ? { ...x, channelCount: routes.length, lastUpdated: Date.now(), status: 'ready' } : x)), channels: [...s.channels, ...routes] }));
        persistNow();
      } catch (err) {
        set((s) => ({ sources: s.sources.map((x) => (x.id === id ? { ...x, status: 'error', errorMessage: err instanceof Error ? err.message : 'Xtream 登录失败' } : x)) }));
        persistNow();
        throw err;
      }
    },

    refreshSource: async (id) => {
      const t = get().sources.find((s) => s.id === id);
      if (!t?.url) return;
      set((s) => ({ sources: s.sources.map((x) => (x.id === id ? { ...x, status: 'syncing', errorMessage: undefined } : x)) }));
      try { await syncM3uContent(id, t.name, await fetchMirrored(t.url), t.epgUrl, t.url); }
      catch (err) { set((s) => ({ importVerifyStatus: null, sources: s.sources.map((x) => (x.id === id ? { ...x, status: 'error', errorMessage: err instanceof Error ? err.message : '刷新失败' } : x)) })); }
    },

    refreshEpgFromUrl: async (url) => {
      const now = Date.now();
      const candidates = Array.from(new Set(url.split(/[,\r\n]+/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s))));
      let lastErr: unknown;
      const batches: EpgProgram[][] = [];
      for (const cand of candidates) {
        try {
          const parsed = parseXmltv(await fetchMirrored(cand)).filter((p) => p.end >= now - LIMITS.EPG_PAST_RETENTION_MS && p.start <= now + LIMITS.EPG_FUTURE_HORIZON_MS);
          if (parsed.length > 0) {
            batches.push(parsed);
            if (parsed.length >= 2000 || batches.length >= 2) break;
          }
        } catch (e) { lastErr = e; }
      }
      if (!batches.length && lastErr) throw lastErr;
      const merged = mergeEpgPrograms(batches);
      if (merged.length > 0) {
        set({ epgIndex: buildEpgIndex(merged), epgUpdatedAt: Date.now() });
        void packEpgCompact(merged).then((blob) => idbSet('epg_gz', blob));
        persistNow();
      }
      return merged.length;
    },

    oneClickRefreshEpg: async () => {
      let dynamicUrls: string[] = [];
      try {
        const { epgPresets } = mergeRepoStatusIntoPresets(JSON.parse(await fetchMirrored(STREAMTV_STATUS_URL)));
        dynamicUrls = epgPresets.map((e) => e.url);
      } catch { /* fallback to local presets */ }
      const rawUrls = [...get().sources.filter((s) => s.enabled && s.epgUrl).flatMap((s) => s.epgUrl!.split(',')), ...dynamicUrls, ...EPG_PRESETS.map((p) => p.url)];
      const urls = Array.from(new Set(rawUrls.map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u)))).slice(0, 8);
      const now = Date.now();
      const settled = await Promise.allSettled(urls.slice(0, 4).map(async (u) => parseXmltv(await fetchMirrored(u)).filter((p) => p.end >= now - LIMITS.EPG_PAST_RETENTION_MS && p.start <= now + LIMITS.EPG_FUTURE_HORIZON_MS)));
      const batches = settled.flatMap((r) => (r.status === 'fulfilled' && r.value.length > 0 ? [r.value] : []));
      if (!batches.length) {
        for (const u of urls.slice(4)) {
          try { const n = await get().refreshEpgFromUrl(u); if (n > 0) return n; } catch { /* next */ }
        }
        throw new Error('所有 EPG 节点暂不可用');
      }
      const merged = mergeEpgPrograms(batches);
      set({ epgIndex: buildEpgIndex(merged), epgUpdatedAt: Date.now() });
      void packEpgCompact(merged).then((blob) => idbSet('epg_gz', blob));
      persistNow();
      return merged.length;
    },

    hydrateLargeData: async () => {
      const [chGz, chLegacy, epgGz, epgLegacy] = await Promise.all([idbGet<Uint8Array>('channels_gz'), idbGet<ChannelRoute[]>('channels'), idbGet<Uint8Array>('epg_gz'), idbGet<EpgProgram[]>('epgPrograms')]);
      const [ch, epg] = await Promise.all([unpackChannelsCompact(chGz ?? chLegacy), unpackEpgCompact(epgGz ?? epgLegacy)]);
      const patch: Partial<AppStateData> = {};
      if (ch?.length) { savedChRef = ch; patch.channels = ch; }
      if (epg?.length) patch.epgIndex = buildEpgIndex(epg);
      if (Object.keys(patch).length) set(patch);
    },

    runHealthProbe: async (limit = 120) => {
      if (get().probing) return;
      const targets = getEnabledChannels().slice(0, limit);
      if (!targets.length) return;
      set({ probing: true, probeProgress: { done: 0, total: targets.length } });
      const outcomes = await probeUrlsBatchUnified(targets.map((t) => t.url), get().globalHeaders.userAgent || 'NexusTV/0.3.0', LIMITS.PROBE_CONCURRENCY);
      const map = new Map<string, { health: ChannelRoute['health']; latencyMs: number }>();
      targets.forEach((t, i) => {
        const o = outcomes[i];
        if (o && !o.skipped) map.set(t.id, { health: o.ok ? (o.latencyMs < 900 ? 'healthy' : 'degraded') : 'offline', latencyMs: o.latencyMs });
      });
      set((s) => ({ probing: false, probeProgress: { done: targets.length, total: targets.length }, channels: map.size ? s.channels.map((c) => (map.has(c.id) ? { ...c, ...map.get(c.id)! } : c)) : s.channels }));
      if (map.size) persistNow();
    },

    importSelectedIndexChannels: (selected) => {
      if (!selected.length) return;
      const [srcId, srcName] = ['src-public-index', '公开索引精选导入'];
      set((s) => {
        const ex = s.sources.find((x) => x.id === srcId);
        const seen = new Set(s.channels.filter((c) => c.sourceId === srcId).map((c) => normalizeStreamUrl(c.url)));
        const fresh = selected.filter((c) => !seen.has(normalizeStreamUrl(c.url))).map((c, i) => ({ ...c, id: `${srcId}-${Date.now()}-${i}`, sourceId: srcId, sourceName: srcName }));
        const meta: PlaylistSource = { id: srcId, name: srcName, type: 'm3u_file', enabled: true, autoRefreshHours: 0, lastUpdated: Date.now(), channelCount: (ex?.channelCount ?? 0) + fresh.length, status: 'ready' };
        return { sources: ex ? s.sources.map((x) => (x.id === srcId ? meta : x)) : [meta, ...s.sources], channels: [...s.channels, ...fresh] };
      });
      persistNow();
    },

    updateGlobalHeaders: (patch) => { set((s) => ({ globalHeaders: { ...s.globalHeaders, ...patch } })); persistNow(); },
    addCleanerRule: (r) => {
      const pattern = r.pattern.trim().slice(0, LIMITS.MAX_CLEANER_REGEX_LEN);
      if (pattern) { set((s) => ({ cleanerRules: [...s.cleanerRules, { ...r, pattern, id: `rule-${Date.now()}` }] })); persistNow(); }
    },
    toggleCleanerRule: (id) => { set((s) => ({ cleanerRules: s.cleanerRules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)) })); persistNow(); },
    removeCleanerRule: (id) => { set((s) => ({ cleanerRules: s.cleanerRules.filter((r) => r.id !== id) })); persistNow(); },
    updatePlayerSettings: (patch) => {
      set((s) => {
        const next = { ...s.playerSettings, ...patch };
        next.osdTimeoutSec = clampNum(next.osdTimeoutSec, LIMITS.OSD_MIN_SEC, LIMITS.OSD_MAX_SEC, 5);
        next.osdOpacity = clampNum(next.osdOpacity, LIMITS.OSD_MIN_OPACITY, LIMITS.OSD_MAX_OPACITY, 0.78);
        next.retryDelaySec = clampNum(next.retryDelaySec, LIMITS.RETRY_MIN_SEC, LIMITS.RETRY_MAX_SEC, 5);
        next.maxRetriesPerRoute = clampNum(next.maxRetriesPerRoute, 1, LIMITS.RETRY_MAX_COUNT, 3);
        next.volume = clampNum(next.volume, 0, 1, 0.8);
        return { playerSettings: next };
      });
      persistNow();
    },
    addScriptService: (svc) => { set((s) => ({ scriptServices: [...s.scriptServices, { ...svc, id: `svc-${Date.now()}`, running: false }] })); persistNow(); },

    toggleScriptService: async (id) => {
      const t = get().scriptServices.find((x) => x.id === id);
      if (!t) return;
      if (t.running) await stopScriptServiceNative(id);
      else await startScriptServiceNative({ id, command: t.command, args: t.args.trim() ? t.args.trim().split(/\s+/) : [] });
      set((s) => ({ scriptServices: s.scriptServices.map((x) => (x.id === id ? { ...x, running: !x.running } : x)) }));
      persistNow();
    },
    removeScriptService: async (id) => { await stopScriptServiceNative(id); set((s) => ({ scriptServices: s.scriptServices.filter((x) => x.id !== id) })); persistNow(); },

    setPinLock: async (pin) => {
      if (!isValidPinFormat(pin)) throw new Error('PIN 格式无效');
      const buf = new Uint8Array(16);
      crypto.getRandomValues(buf);
      const salt = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
      pinFails = 0;
      set({ pinHash: await sha256Hex(`${salt}:${pin}`), pinSalt: salt, pinLocked: false, pinLockoutUntil: 0 });
      persistNow();
    },
    clearPinLock: () => { pinFails = 0; set({ pinHash: undefined, pinSalt: undefined, pinLocked: false, pinLockoutUntil: 0 }); persistNow(); },
    lockApp: () => { if (get().pinHash) set({ pinLocked: true }); },

    unlockWithPin: async (pin) => {
      const { pinHash, pinSalt, pinLockoutUntil } = get();
      if (Date.now() < pinLockoutUntil) return false;
      if (!pinHash || !pinSalt || (await sha256Hex(`${pinSalt}:${pin}`)) === pinHash) {
        pinFails = 0;
        set({ pinLocked: false, pinLockoutUntil: 0 });
        return true;
      }
      if (++pinFails >= LIMITS.PIN_MAX_ATTEMPTS) { pinFails = 0; set({ pinLockoutUntil: Date.now() + LIMITS.PIN_LOCKOUT_MS }); }
      return false;
    },

    exportBackupJson: () => {
      const s = get();
      return JSON.stringify({ version: '0.4.0', exportedAt: Date.now(), sources: s.sources, favorites: s.favorites, hiddenGroups: s.hiddenGroups, cleanerRules: s.cleanerRules, playerSettings: s.playerSettings, globalHeaders: s.globalHeaders, scriptServices: s.scriptServices }, null, 2);
    },

    importBackupJson: (json) => {
      const d = JSON.parse(json);
      set((s) => ({
        sources: Array.isArray(d.sources) ? d.sources : s.sources,
        favorites: Array.isArray(d.favorites) ? d.favorites : s.favorites,
        hiddenGroups: Array.isArray(d.hiddenGroups) ? d.hiddenGroups : s.hiddenGroups,
        cleanerRules: Array.isArray(d.cleanerRules) ? d.cleanerRules : s.cleanerRules,
        playerSettings: d.playerSettings ? { ...s.playerSettings, ...d.playerSettings } : s.playerSettings,
        globalHeaders: d.globalHeaders ? { ...s.globalHeaders, ...d.globalHeaders } : s.globalHeaders,
        scriptServices: Array.isArray(d.scriptServices) ? d.scriptServices : s.scriptServices,
      }));
      persistNow();
    },

    resetDemoData: () => {
      localStorage.removeItem(STORAGE_KEY);
      void idbClear();
      savedChRef = DEMO_CHANNELS;
      set({ sources: DEMO_SOURCES, channels: DEMO_CHANNELS, epgIndex: DEMO_EPG_INDEX, favorites: DEFAULT_FAVORITES, hiddenGroups: [], preferredRouteByKey: {}, cleanerRules: DEFAULT_CLEANER_RULES, history: [], playerSettings: DEFAULT_SETTINGS, globalHeaders: DEFAULT_HEADERS });
    },
  };
});
