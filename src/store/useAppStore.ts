import { create } from 'zustand';
import type {
  ChannelRoute,
  EpgProgram,
  GlobalHeadersConfig,
  LiveViewMode,
  MergedChannel,
  NameCleanerRule,
  NavTab,
  NetworkRegion,
  PlayerSettings,
  PlaylistSource,
  ScriptServiceItem,
  ThemeMode,
  WatchHistoryItem,
} from '../types/iptv';
import {
  DEFAULT_CLEANER_RULES,
  DEMO_CHANNELS,
  DEMO_EPG,
  DEMO_SOURCES,
} from '../data/demoData';
import { DEFAULT_INDEX_PAGES_TEXT, STREAMTV_DEFAULT_EPG } from '../data/presets';
import { channelMergeKey, mergeChannels, normalizeStreamUrl } from '../utils/channelMerge';
import { extractPlaylistLinksFromHtml } from '../utils/indexExtractor';
import { fetchTextWithMirrors, parseM3U } from '../utils/m3uParser';
import { buildCatchupUrl, parseXmltv } from '../utils/epgParser';
import { idbGet, idbSet } from '../utils/idbStorage';
import { isRouteCompatibleWithRegion, resolveEffectiveRegion } from '../utils/networkEnv';
import {
  isDevServerProxyAvailable,
  startScriptServiceNative,
  stopScriptServiceNative,
} from '../utils/tauriBridge';

const STORAGE_KEY = 'nexustv_state_v1';

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface PersistedState {
  theme: ThemeMode;
  tvMode: boolean;
  sidebarCompact: boolean;
  liveViewMode: LiveViewMode;
  sources: PlaylistSource[];
  channels: ChannelRoute[];
  epgPrograms: EpgProgram[];
  favorites: string[];
  hiddenGroups: string[];
  preferredRouteByKey: Record<string, string>;
  cleanerRules: NameCleanerRule[];
  history: WatchHistoryItem[];
  playerSettings: PlayerSettings;
  globalHeaders: GlobalHeadersConfig;
  scriptServices: ScriptServiceItem[];
  pinHash?: string;
  pinSalt?: string;
  networkRegion?: NetworkRegion;
  verifyOnImport?: boolean;
  pruneOfflineOnImport?: boolean;
  indexPagesText?: string;
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePersisted(state: PersistedState) {
  try {
    // 大体积频道列表与 EPG 写入 IndexedDB，避免超过 localStorage 5MB 限制
    void idbSet('channels', state.channels);
    void idbSet('epgPrograms', state.epgPrograms);
    const lightweight = {
      ...state,
      channels: state.channels.length <= 800 ? state.channels : [],
      epgPrograms: state.epgPrograms.length <= 800 ? state.epgPrograms : [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweight));
  } catch {
    // ignore quota errors
  }
}

const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  osdTimeoutSec: 5,
  osdOpacity: 0.78,
  showChannelNumbers: true,
  showGuidePreview: true,
  enableLiveCardPreview: true,
  playbackSpeed: 1.0,
  volume: 0.8,
  muted: false,
  retryDelaySec: 5,
  maxRetriesPerRoute: 3,
};

const DEFAULT_GLOBAL_HEADERS: GlobalHeadersConfig = {
  userAgent: '',
  customHeaders: '',
};

interface AppStore {
  activeTab: NavTab;
  theme: ThemeMode;
  tvMode: boolean;
  sidebarCompact: boolean;
  liveViewMode: LiveViewMode;
  commandPaletteOpen: boolean;

  sources: PlaylistSource[];
  channels: ChannelRoute[];
  epgPrograms: EpgProgram[];
  favorites: string[];
  hiddenGroups: string[];
  preferredRouteByKey: Record<string, string>;
  cleanerRules: NameCleanerRule[];
  history: WatchHistoryItem[];
  playerSettings: PlayerSettings;
  globalHeaders: GlobalHeadersConfig;
  scriptServices: ScriptServiceItem[];
  pinHash?: string;
  pinSalt?: string;
  pinLocked: boolean;

  // Active playback state
  activeChannelKey: string | null;
  activeRoute: ChannelRoute | null;
  activeCatchupProgram: EpgProgram | null;
  activePlayUrl: string | null;
  isFullscreenPlayer: boolean;
  isPlaying: boolean;
  probing: boolean;
  probeProgress: { done: number; total: number };
  networkRegion: NetworkRegion;
  detectedRegion: 'cn' | 'overseas';
  verifyOnImport: boolean;
  pruneOfflineOnImport: boolean;
  importVerifyStatus: string | null;
  indexPagesText: string;
  discoverProgress: {
    running: boolean;
    stage: string;
    done: number;
    total: number;
    foundPlaylists: number;
    aliveRoutes: number;
  } | null;

  // Derived helpers
  getEnabledChannels: () => ChannelRoute[];
  getMergedChannels: () => MergedChannel[];
  getGroups: () => { name: string; count: number; hidden: boolean }[];
  getCurrentProgram: (channel: ChannelRoute) => EpgProgram | undefined;
  getProgramsForChannel: (channel: ChannelRoute) => EpgProgram[];

  // Actions
  setActiveTab: (tab: NavTab) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTvMode: () => void;
  toggleSidebarCompact: () => void;
  setLiveViewMode: (mode: LiveViewMode) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setNetworkRegion: (region: NetworkRegion) => void;
  setVerifyOnImport: (v: boolean) => void;
  setPruneOfflineOnImport: (v: boolean) => void;
  setIndexPagesText: (text: string) => void;
  autoDiscoverOpenSources: () => Promise<void>;
  runDueSilentRefreshes: () => Promise<void>;
  setSourceRefreshHours: (sourceId: string, hours: number) => void;
  detectNetworkRegion: () => Promise<void>;

  playChannel: (merged: MergedChannel, route?: ChannelRoute, catchupProgram?: EpgProgram) => void;
  switchRoute: (channelKey: string, route: ChannelRoute) => void;
  autoFailoverRoute: () => boolean;
  stopPlayback: () => void;
  setFullscreenPlayer: (full: boolean) => void;
  setIsPlaying: (playing: boolean) => void;
  zapChannel: (direction: 'next' | 'prev') => void;

  toggleFavorite: (channelKey: string) => void;
  toggleGroupHidden: (groupName: string) => void;
  toggleSourceEnabled: (sourceId: string) => void;
  removeSource: (sourceId: string) => void;
  addM3uSource: (params: { name: string; url?: string; rawContent?: string; epgUrl?: string }) => Promise<void>;
  addXtreamSource: (params: { name: string; host: string; username: string; password: string }) => Promise<void>;
  refreshSource: (sourceId: string) => Promise<void>;
  refreshEpgFromUrl: (url: string) => Promise<number>;
  oneClickRefreshEpg: () => Promise<number>;
  hydrateLargeData: () => Promise<void>;
  runHealthProbe: (limit?: number) => Promise<void>;
  importSelectedIndexChannels: (channels: ChannelRoute[]) => void;
  updateGlobalHeaders: (patch: Partial<GlobalHeadersConfig>) => void;

  addCleanerRule: (rule: Omit<NameCleanerRule, 'id'>) => void;
  toggleCleanerRule: (id: string) => void;
  removeCleanerRule: (id: string) => void;
  updatePlayerSettings: (patch: Partial<PlayerSettings>) => void;
  addScriptService: (svc: Omit<ScriptServiceItem, 'id' | 'running'>) => void;
  toggleScriptService: (id: string) => Promise<void>;
  removeScriptService: (id: string) => Promise<void>;
  setPinLock: (pin: string) => Promise<void>;
  clearPinLock: () => void;
  lockApp: () => void;
  unlockWithPin: (pin: string) => Promise<boolean>;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => void;
  resetDemoData: () => void;
}

const persisted = loadPersisted();

export const useAppStore = create<AppStore>((set, get) => {
  let persistTimer: number | null = null;
  const persistNow = () => {
    if (persistTimer !== null) window.clearTimeout(persistTimer);
    persistTimer = window.setTimeout(() => {
      persistTimer = null;
      const s = get();
      savePersisted({
        theme: s.theme,
        tvMode: s.tvMode,
        sidebarCompact: s.sidebarCompact,
        liveViewMode: s.liveViewMode,
        sources: s.sources,
        channels: s.channels,
        epgPrograms: s.epgPrograms,
        favorites: s.favorites,
        hiddenGroups: s.hiddenGroups,
        preferredRouteByKey: s.preferredRouteByKey,
        cleanerRules: s.cleanerRules,
        history: s.history,
        playerSettings: s.playerSettings,
        globalHeaders: s.globalHeaders,
        scriptServices: s.scriptServices,
        pinHash: s.pinHash,
        pinSalt: s.pinSalt,
        networkRegion: s.networkRegion,
        verifyOnImport: s.verifyOnImport,
        pruneOfflineOnImport: s.pruneOfflineOnImport,
        indexPagesText: s.indexPagesText,
      });
    }, 500);
  };

  // Reference-memoized caches to keep every render O(1)
  let cachedEnabledSrcRef: PlaylistSource[] | null = null;
  let cachedEnabledChRef: ChannelRoute[] | null = null;
  let cachedEnabledOut: ChannelRoute[] = [];

  let cachedMergedInputRef: ChannelRoute[] | null = null;
  let cachedFavRef: string[] | null = null;
  let cachedPrefRef: Record<string, string> | null = null;
  let cachedRulesRef: NameCleanerRule[] | null = null;
  let cachedMergedOut: MergedChannel[] = [];

  let cachedGroupsMergedRef: MergedChannel[] | null = null;
  let cachedHiddenRef: string[] | null = null;
  let cachedGroupsOut: { name: string; count: number; hidden: boolean }[] = [];

  let cachedEpgRef: EpgProgram[] | null = null;
  let cachedEpgIndex = new Map<string, EpgProgram[]>();

  return {
    activeTab: 'home',
    theme: persisted.theme ?? 'dark',
    tvMode: persisted.tvMode ?? false,
    sidebarCompact: persisted.sidebarCompact ?? false,
    liveViewMode: persisted.liveViewMode ?? 'merged',
    commandPaletteOpen: false,

    sources: persisted.sources ?? DEMO_SOURCES,
    channels: persisted.channels ?? DEMO_CHANNELS,
    epgPrograms: persisted.epgPrograms ?? DEMO_EPG,
    favorites: persisted.favorites ?? ['cctv-1', 'cctv-5', 'cgtn_doc', '4khdr超高清测试台'],
    hiddenGroups: persisted.hiddenGroups ?? [],
    preferredRouteByKey: persisted.preferredRouteByKey ?? {},
    cleanerRules: persisted.cleanerRules ?? DEFAULT_CLEANER_RULES,
    history: persisted.history ?? [],
    playerSettings: { ...DEFAULT_PLAYER_SETTINGS, ...(persisted.playerSettings ?? {}) },
    globalHeaders: { ...DEFAULT_GLOBAL_HEADERS, ...(persisted.globalHeaders ?? {}) },
    scriptServices: persisted.scriptServices ?? [
      {
        id: 'svc-demo-proxy',
        name: '本地 IPTV 聚合代理服务',
        command: 'python',
        args: '-m http.server 35455',
        port: 35455,
        lanEnabled: false,
        running: false,
        playlistEndpoint: '/live.m3u',
      },
    ],
    pinHash: persisted.pinHash,
    pinSalt: persisted.pinSalt,
    pinLocked: Boolean(persisted.pinHash),

    activeChannelKey: null,
    activeRoute: null,
    activeCatchupProgram: null,
    activePlayUrl: null,
    isFullscreenPlayer: false,
    isPlaying: false,
    probing: false,
    probeProgress: { done: 0, total: 0 },
    networkRegion: persisted.networkRegion ?? 'auto',
    detectedRegion: 'cn',
    verifyOnImport: persisted.verifyOnImport ?? true,
    pruneOfflineOnImport: persisted.pruneOfflineOnImport ?? true,
    importVerifyStatus: null,
    indexPagesText: persisted.indexPagesText ?? DEFAULT_INDEX_PAGES_TEXT,
    discoverProgress: null,

    getEnabledChannels: () => {
      const { sources, channels } = get();
      if (cachedEnabledSrcRef === sources && cachedEnabledChRef === channels) {
        return cachedEnabledOut;
      }
      const enabledIds = new Set(sources.filter((s) => s.enabled).map((s) => s.id));
      cachedEnabledOut = channels.filter((c) => enabledIds.has(c.sourceId));
      cachedEnabledSrcRef = sources;
      cachedEnabledChRef = channels;
      return cachedEnabledOut;
    },

    getMergedChannels: () => {
      const { favorites, preferredRouteByKey, cleanerRules } = get();
      const enabledChannels = get().getEnabledChannels();
      if (
        cachedMergedInputRef === enabledChannels &&
        cachedFavRef === favorites &&
        cachedPrefRef === preferredRouteByKey &&
        cachedRulesRef === cleanerRules
      ) {
        return cachedMergedOut;
      }
      cachedMergedOut = mergeChannels(
        enabledChannels,
        new Set(favorites),
        preferredRouteByKey,
        cleanerRules,
      );
      cachedMergedInputRef = enabledChannels;
      cachedFavRef = favorites;
      cachedPrefRef = preferredRouteByKey;
      cachedRulesRef = cleanerRules;
      return cachedMergedOut;
    },

    getGroups: () => {
      const { hiddenGroups } = get();
      const merged = get().getMergedChannels();
      if (cachedGroupsMergedRef === merged && cachedHiddenRef === hiddenGroups) {
        return cachedGroupsOut;
      }
      const hiddenSet = new Set(hiddenGroups);
      const counts = new Map<string, number>();
      for (const ch of merged) {
        counts.set(ch.group, (counts.get(ch.group) ?? 0) + 1);
      }
      cachedGroupsOut = Array.from(counts.entries()).map(([name, count]) => ({
        name,
        count,
        hidden: hiddenSet.has(name),
      }));
      cachedGroupsMergedRef = merged;
      cachedHiddenRef = hiddenGroups;
      return cachedGroupsOut;
    },

    getCurrentProgram: (channel) => {
      const programs = get().getProgramsForChannel(channel);
      const now = Date.now();
      return programs.find((p) => p.start <= now && p.end > now) ?? programs[0];
    },

    getProgramsForChannel: (channel) => {
      const { epgPrograms } = get();
      if (cachedEpgRef !== epgPrograms) {
        const index = new Map<string, EpgProgram[]>();
        for (const p of epgPrograms) {
          const pid = p.channelId.toLowerCase();
          const mKey = channelMergeKey(pid);
          for (const k of pid === mKey ? [pid] : [pid, mKey]) {
            const arr = index.get(k);
            if (arr) arr.push(p);
            else index.set(k, [p]);
          }
        }
        cachedEpgIndex = index;
        cachedEpgRef = epgPrograms;
      }
      const id = (channel.tvgId || '').toLowerCase();
      if (id) {
        const byId = cachedEpgIndex.get(id);
        if (byId && byId.length > 0) return byId;
      }
      return cachedEpgIndex.get(channelMergeKey(channel.name)) ?? [];
    },

    setActiveTab: (tab) => set({ activeTab: tab }),
    setTheme: (theme) => {
      set({ theme });
      persistNow();
    },
    toggleTvMode: () => {
      set((s) => ({ tvMode: !s.tvMode }));
      persistNow();
    },
    toggleSidebarCompact: () => {
      set((s) => ({ sidebarCompact: !s.sidebarCompact }));
      persistNow();
    },
    setLiveViewMode: (liveViewMode) => {
      set({ liveViewMode });
      persistNow();
    },
    setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
    setNetworkRegion: (networkRegion) => {
      set({ networkRegion });
      persistNow();
    },
    setVerifyOnImport: (verifyOnImport) => {
      set({ verifyOnImport });
      persistNow();
    },
    setPruneOfflineOnImport: (pruneOfflineOnImport) => {
      set({ pruneOfflineOnImport });
      persistNow();
    },
    setIndexPagesText: (indexPagesText) => {
      set({ indexPagesText });
      persistNow();
    },
    autoDiscoverOpenSources: async () => {
      if (get().discoverProgress?.running) return;
      const effectiveRegion = resolveEffectiveRegion(get().networkRegion, get().detectedRegion);
      const seeds = get()
        .indexPagesText.split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#') && /^https?:\/\//i.test(l));

      if (seeds.length === 0) return;

      const autoSourceId = 'src-auto-discover';
      set({
        discoverProgress: {
          running: true,
          stage: `正在历寻 ${seeds.length} 个开放订阅与索引页...`,
          done: 0,
          total: seeds.length,
          foundPlaylists: 0,
          aliveRoutes: 0,
        },
      });

      const playlistQueue = new Set<string>();
      const collected: ChannelRoute[] = [];
      const seenUrls = new Set<string>();

      // 1. 历寻索引页，如果是 HTML 自动提取 .m3u/.m3u8/.txt 链接
      for (let i = 0; i < seeds.length; i++) {
        const seed = seeds[i];
        try {
          const text = await fetchTextWithMirrors(seed, effectiveRegion);
          const trimmed = text.trimStart();
          if (trimmed.startsWith('<!') || trimmed.toLowerCase().startsWith('<html')) {
            const links = extractPlaylistLinksFromHtml(text, seed).slice(0, 5);
            links.forEach((l) => playlistQueue.add(l));
          } else {
            playlistQueue.add(seed);
            const parsed = parseM3U(text, autoSourceId, '全网自动历寻');
            for (const ch of parsed.channels) {
              if (!isRouteCompatibleWithRegion(ch.url, effectiveRegion, false)) continue;
              const norm = normalizeStreamUrl(ch.url);
              if (seenUrls.has(norm)) continue;
              seenUrls.add(norm);
              collected.push(ch);
            }
          }
        } catch {
          // skip unreachable seed
        }
        set((s) => ({
          discoverProgress: s.discoverProgress
            ? {
                ...s.discoverProgress,
                done: i + 1,
                foundPlaylists: playlistQueue.size,
              }
            : null,
        }));
      }

      // 2. 抓取从 HTML 索引页提取出的订阅链接（排除已直接解析过的 seed）
      const extraPlaylists = Array.from(playlistQueue).filter((u) => !seeds.includes(u));
      for (let i = 0; i < extraPlaylists.length; i++) {
        const plUrl = extraPlaylists[i];
        set((s) => ({
          discoverProgress: s.discoverProgress
            ? {
                ...s.discoverProgress,
                stage: `正在解析提取出的订阅 (${i + 1}/${extraPlaylists.length})...`,
              }
            : null,
        }));
        try {
          const text = await fetchTextWithMirrors(plUrl, effectiveRegion);
          const parsed = parseM3U(text, autoSourceId, '全网自动历寻');
          for (const ch of parsed.channels) {
            if (!isRouteCompatibleWithRegion(ch.url, effectiveRegion, false)) continue;
            const norm = normalizeStreamUrl(ch.url);
            if (seenUrls.has(norm)) continue;
            seenUrls.add(norm);
            collected.push(ch);
          }
        } catch {
          // skip failed extracted playlist
        }
      }

      // 3. 2-hop 测活精选（优先抽检前 160 路）
      const sampleLimit = Math.min(collected.length, 160);
      const toProbe = collected.slice(0, sampleLimit);
      const rest = collected.slice(sampleLimit);
      const ua = get().globalHeaders.userAgent || 'NexusTV/0.3.0';
      const useDevProbe = isDevServerProxyAvailable();
      const checked = new Map<string, { health: ChannelRoute['health']; latencyMs: number }>();

      for (let i = 0; i < toProbe.length; i += 16) {
        const batch = toProbe.slice(i, i + 16);
        set((s) => ({
          discoverProgress: s.discoverProgress
            ? {
                ...s.discoverProgress,
                stage: `2-hop 测活筛选中 (${Math.min(sampleLimit, i + batch.length)}/${sampleLimit})...`,
                done: Math.min(sampleLimit, i + batch.length),
                total: sampleLimit,
              }
            : null,
        }));
        await Promise.all(
          batch.map(async (ch) => {
            try {
              if (useDevProbe) {
                const q = new URLSearchParams({ url: ch.url, ua: ch.userAgent || ua });
                const res = await fetch(`/api/probe?${q.toString()}`);
                const data = (await res.json()) as { ok: boolean; latencyMs: number };
                checked.set(ch.id, {
                  health: !data.ok
                    ? 'offline'
                    : data.latencyMs >= 1800
                      ? 'degraded'
                      : 'healthy',
                  latencyMs: data.latencyMs,
                });
              }
            } catch {
              checked.set(ch.id, { health: 'offline', latencyMs: 3500 });
            }
          }),
        );
      }

      const verified = [...toProbe, ...rest]
        .map((c, idx) => {
          const hit = checked.get(c.id);
          return {
            ...c,
            id: `${autoSourceId}-${Date.now()}-${idx}`,
            ...(hit ? { health: hit.health, latencyMs: hit.latencyMs } : {}),
          };
        })
        .filter((c) => !get().pruneOfflineOnImport || c.health !== 'offline');

      const aliveCount = verified.filter((c) => c.health === 'healthy' || c.health === 'degraded').length;

      set((s) => {
        const exists = s.sources.some((src) => src.id === autoSourceId);
        const autoSource: PlaylistSource = {
          id: autoSourceId,
          name: '全网自动历寻聚合源',
          type: 'm3u_url',
          url: seeds[0],
          epgUrl: STREAMTV_DEFAULT_EPG,
          enabled: true,
          autoRefreshHours: 4,
          lastUpdated: Date.now(),
          channelCount: verified.length,
          status: 'ready',
        };
        return {
          sources: exists
            ? s.sources.map((src) => (src.id === autoSourceId ? autoSource : src))
            : [autoSource, ...s.sources],
          channels: [...s.channels.filter((c) => c.sourceId !== autoSourceId), ...verified],
          discoverProgress: {
            running: false,
            stage: `历寻完成：共发现 ${playlistQueue.size} 个订阅列表，核实入库 ${verified.length} 路（其中 ${aliveCount} 路实测可用）`,
            done: sampleLimit,
            total: sampleLimit,
            foundPlaylists: playlistQueue.size,
            aliveRoutes: aliveCount,
          },
        };
      });
      persistNow();
    },
    runDueSilentRefreshes: async () => {
      const now = Date.now();
      const due = get().sources.filter((src) => {
        if (!src.enabled || src.status === 'syncing') return false;
        const intervalMs = Math.max(1, src.autoRefreshHours || 6) * 3600 * 1000;
        return now - (src.lastUpdated ?? 0) >= intervalMs;
      });
      for (const src of due) {
        try {
          await get().refreshSource(src.id);
        } catch {
          // silent background refresh ignores transient errors
        }
      }
    },
    setSourceRefreshHours: (sourceId, hours) => {
      set((s) => ({
        sources: s.sources.map((src) =>
          src.id === sourceId ? { ...src, autoRefreshHours: hours } : src,
        ),
      }));
      persistNow();
    },
    detectNetworkRegion: async () => {
      if (!isDevServerProxyAvailable()) return;
      try {
        const res = await fetch('/api/net-env');
        const data = (await res.json()) as { region?: 'cn' | 'overseas' };
        if (data.region === 'cn' || data.region === 'overseas') {
          set({ detectedRegion: data.region });
        }
      } catch {
        // keep default
      }
    },

    playChannel: (merged, route, catchupProgram) => {
      const chosen = route ?? merged.primary;
      const playUrl = catchupProgram ? buildCatchupUrl(chosen, catchupProgram) : chosen.url;
      const currentProg = catchupProgram ?? get().getCurrentProgram(chosen);

      set((s) => {
        const nextHistory: WatchHistoryItem[] = [
          {
            channelKey: merged.key,
            channelName: merged.displayName,
            logo: merged.logoCandidates[0],
            group: merged.group,
            routeId: chosen.id,
            watchedAt: Date.now(),
            programTitle: currentProg?.title,
          },
          ...s.history.filter((h) => h.channelKey !== merged.key),
        ].slice(0, 24);

        return {
          activeChannelKey: merged.key,
          activeRoute: chosen,
          activeCatchupProgram: catchupProgram ?? null,
          activePlayUrl: playUrl,
          isFullscreenPlayer: true,
          isPlaying: true,
          history: nextHistory,
        };
      });
      persistNow();
    },

    switchRoute: (channelKey, route) => {
      set((s) => ({
        activeRoute: s.activeChannelKey === channelKey ? route : s.activeRoute,
        activePlayUrl: s.activeChannelKey === channelKey ? route.url : s.activePlayUrl,
        activeCatchupProgram: null,
        preferredRouteByKey: { ...s.preferredRouteByKey, [channelKey]: route.id },
      }));
      persistNow();
    },

    autoFailoverRoute: () => {
      const { activeChannelKey, activeRoute } = get();
      if (!activeChannelKey || !activeRoute) return false;
      const merged = get().getMergedChannels().find((m) => m.key === activeChannelKey);
      if (!merged || merged.routes.length <= 1) return false;
      const idx = merged.routes.findIndex((r) => r.id === activeRoute.id);
      const next = merged.routes[(idx + 1) % merged.routes.length];
      if (!next || next.id === activeRoute.id) return false;
      set({
        activeRoute: next,
        activePlayUrl: next.url,
        activeCatchupProgram: null,
      });
      return true;
    },

    stopPlayback: () =>
      set({
        activeChannelKey: null,
        activeRoute: null,
        activeCatchupProgram: null,
        activePlayUrl: null,
        isFullscreenPlayer: false,
        isPlaying: false,
      }),

    setFullscreenPlayer: (isFullscreenPlayer) => set({ isFullscreenPlayer }),
    setIsPlaying: (isPlaying) => set({ isPlaying }),

    zapChannel: (direction) => {
      const { activeChannelKey } = get();
      const merged = get().getMergedChannels();
      if (merged.length === 0) return;
      const curIdx = merged.findIndex((m) => m.key === activeChannelKey);
      const nextIdx =
        curIdx < 0
          ? 0
          : direction === 'next'
            ? (curIdx + 1) % merged.length
            : (curIdx - 1 + merged.length) % merged.length;
      get().playChannel(merged[nextIdx]);
    },

    toggleFavorite: (channelKey) => {
      set((s) => {
        const exists = s.favorites.includes(channelKey);
        const favorites = exists
          ? s.favorites.filter((k) => k !== channelKey)
          : [channelKey, ...s.favorites];
        return { favorites };
      });
      persistNow();
    },

    toggleGroupHidden: (groupName) => {
      set((s) => {
        const exists = s.hiddenGroups.includes(groupName);
        const hiddenGroups = exists
          ? s.hiddenGroups.filter((g) => g !== groupName)
          : [...s.hiddenGroups, groupName];
        return { hiddenGroups };
      });
      persistNow();
    },

    toggleSourceEnabled: (sourceId) => {
      set((s) => ({
        sources: s.sources.map((src) =>
          src.id === sourceId ? { ...src, enabled: !src.enabled } : src,
        ),
      }));
      persistNow();
    },

    removeSource: (sourceId) => {
      set((s) => ({
        sources: s.sources.filter((src) => src.id !== sourceId),
        channels: s.channels.filter((ch) => ch.sourceId !== sourceId),
      }));
      persistNow();
    },

    addM3uSource: async ({ name, url, rawContent, epgUrl }) => {
      const id = `src-${Date.now()}`;
      const newSrc: PlaylistSource = {
        id,
        name: name.trim() || '自定义 M3U 源',
        type: url ? 'm3u_url' : 'm3u_file',
        url,
        epgUrl,
        enabled: true,
        autoRefreshHours: 6,
        channelCount: 0,
        status: 'syncing',
      };
      set((s) => ({ sources: [newSrc, ...s.sources] }));

      const effectiveRegion = resolveEffectiveRegion(get().networkRegion, get().detectedRegion);
      const prepareChannels = async (rawChannels: ChannelRoute[]): Promise<ChannelRoute[]> => {
        const compatible = rawChannels.filter((c) =>
          isRouteCompatibleWithRegion(c.url, effectiveRegion, false),
        );
        if (!get().verifyOnImport || compatible.length === 0) return compatible;

        const sampleLimit = Math.min(compatible.length, 150);
        const toProbe = compatible.slice(0, sampleLimit);
        const rest = compatible.slice(sampleLimit);
        const ua = get().globalHeaders.userAgent || 'NexusTV/0.3.0';
        const useDevProbe = isDevServerProxyAvailable();
        const checked = new Map<string, { health: ChannelRoute['health']; latencyMs: number }>();

        const concurrency = 15;
        for (let i = 0; i < toProbe.length; i += concurrency) {
          const batch = toProbe.slice(i, i + concurrency);
          set({
            importVerifyStatus: `正在按${effectiveRegion === 'cn' ? '国内' : '海外'}网络核实线路 ${Math.min(sampleLimit, i + batch.length)}/${sampleLimit}...`,
          });
          await Promise.all(
            batch.map(async (ch) => {
              const t0 = Date.now();
              try {
                if (useDevProbe) {
                  const q = new URLSearchParams({ url: ch.url, ua: ch.userAgent || ua });
                  const res = await fetch(`/api/probe?${q.toString()}`);
                  const data = (await res.json()) as { ok: boolean; latencyMs: number };
                  checked.set(ch.id, {
                    health: !data.ok
                      ? 'offline'
                      : data.latencyMs >= 1800
                        ? 'degraded'
                        : 'healthy',
                    latencyMs: data.latencyMs,
                  });
                } else {
                  const res = await fetch(ch.url, { method: 'HEAD' });
                  const latencyMs = Date.now() - t0;
                  checked.set(ch.id, {
                    health: res.ok ? (latencyMs >= 1800 ? 'degraded' : 'healthy') : 'offline',
                    latencyMs,
                  });
                }
              } catch {
                checked.set(ch.id, { health: 'offline', latencyMs: 3500 });
              }
            }),
          );
        }

        const updated = [...toProbe, ...rest].map((c) => {
          const hit = checked.get(c.id);
          return hit ? { ...c, health: hit.health, latencyMs: hit.latencyMs } : c;
        });

        const finalList = get().pruneOfflineOnImport
          ? updated.filter((c) => c.health !== 'offline')
          : updated;
        const removed = rawChannels.length - finalList.length;
        set({
          importVerifyStatus: `核实完成（${effectiveRegion === 'cn' ? '国内' : '海外'}网络）：保留 ${finalList.length} 路，过滤 ${removed} 路失效/不兼容线路`,
        });
        return finalList;
      };

      try {
        const text = rawContent ?? (url ? await fetchTextWithMirrors(url, effectiveRegion) : '');
        const parsed = parseM3U(text, id, newSrc.name);
        const verifiedChannels = await prepareChannels(parsed.channels);
        const resolvedEpg = newSrc.epgUrl || parsed.epgUrl;
        set((s) => ({
          sources: s.sources.map((src) =>
            src.id === id
              ? {
                  ...src,
                  epgUrl: resolvedEpg,
                  channelCount: verifiedChannels.length,
                  lastUpdated: Date.now(),
                  status: 'ready',
                }
              : src,
          ),
          channels: [...s.channels, ...verifiedChannels],
        }));
        if (resolvedEpg) {
          void get().refreshEpgFromUrl(resolvedEpg).catch(() => {});
        }
      } catch (err) {
        set((s) => ({
          importVerifyStatus: null,
          sources: s.sources.map((src) =>
            src.id === id
              ? {
                  ...src,
                  status: 'error',
                  errorMessage: err instanceof Error ? err.message : '导入失败',
                }
              : src,
          ),
        }));
      }
      persistNow();
    },

    addXtreamSource: async ({ name, host, username, password }) => {
      const cleanHost = host.replace(/\/+$/, '');
      const m3uUrl = `${cleanHost}/get.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&type=m3u_plus&output=ts`;
      const epgUrl = `${cleanHost}/xmltv.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
      const id = `xtream-${Date.now()}`;

      const newSrc: PlaylistSource = {
        id,
        name: name.trim() || 'Xtream Codes 订阅',
        type: 'xtream',
        url: m3uUrl,
        xtreamHost: cleanHost,
        xtreamUsername: username,
        xtreamPassword: password,
        epgUrl,
        enabled: true,
        autoRefreshHours: 6,
        channelCount: 0,
        status: 'syncing',
      };
      set((s) => ({ sources: [newSrc, ...s.sources] }));

      try {
        const text = await fetchTextWithMirrors(m3uUrl);
        const parsed = parseM3U(text, id, newSrc.name);
        set((s) => ({
          sources: s.sources.map((src) =>
            src.id === id
              ? {
                  ...src,
                  channelCount: parsed.channels.length,
                  lastUpdated: Date.now(),
                  status: 'ready',
                }
              : src,
          ),
          channels: [...s.channels, ...parsed.channels],
        }));
      } catch (err) {
        set((s) => ({
          sources: s.sources.map((src) =>
            src.id === id
              ? {
                  ...src,
                  status: 'error',
                  errorMessage: err instanceof Error ? err.message : 'Xtream 连接失败',
                }
              : src,
          ),
        }));
      }
      persistNow();
    },

    refreshSource: async (sourceId) => {
      if (sourceId === 'src-auto-discover') {
        await get().autoDiscoverOpenSources();
        return;
      }
      const src = get().sources.find((s) => s.id === sourceId);
      if (!src || !src.url) return;
      set((s) => ({
        sources: s.sources.map((item) =>
          item.id === sourceId ? { ...item, status: 'syncing', errorMessage: undefined } : item,
        ),
      }));
      const effectiveRegion = resolveEffectiveRegion(get().networkRegion, get().detectedRegion);
      try {
        const text = await fetchTextWithMirrors(src.url, effectiveRegion);
        const parsed = parseM3U(text, src.id, src.name);
        const compatible = parsed.channels.filter((c) =>
          isRouteCompatibleWithRegion(c.url, effectiveRegion, false),
        );
        const finalChannels = get().pruneOfflineOnImport
          ? await (async () => {
              const sampleLimit = Math.min(compatible.length, 150);
              const toProbe = compatible.slice(0, sampleLimit);
              const rest = compatible.slice(sampleLimit);
              const ua = get().globalHeaders.userAgent || 'NexusTV/0.3.0';
              const useDevProbe = isDevServerProxyAvailable();
              const checked = new Map<string, { health: ChannelRoute['health']; latencyMs: number }>();
              for (let i = 0; i < toProbe.length; i += 15) {
                const batch = toProbe.slice(i, i + 15);
                set({
                  importVerifyStatus: `正在刷新并核实 ${Math.min(sampleLimit, i + batch.length)}/${sampleLimit}...`,
                });
                await Promise.all(
                  batch.map(async (ch) => {
                    try {
                      if (useDevProbe) {
                        const q = new URLSearchParams({ url: ch.url, ua: ch.userAgent || ua });
                        const res = await fetch(`/api/probe?${q.toString()}`);
                        const data = (await res.json()) as { ok: boolean; latencyMs: number };
                        checked.set(ch.id, {
                          health: !data.ok
                            ? 'offline'
                            : data.latencyMs >= 1800
                              ? 'degraded'
                              : 'healthy',
                          latencyMs: data.latencyMs,
                        });
                      }
                    } catch {
                      checked.set(ch.id, { health: 'offline', latencyMs: 3500 });
                    }
                  }),
                );
              }
              const merged = [...toProbe, ...rest].map((c) => {
                const hit = checked.get(c.id);
                return hit ? { ...c, health: hit.health, latencyMs: hit.latencyMs } : c;
              });
              const kept = merged.filter((c) => c.health !== 'offline');
              set({
                importVerifyStatus: `刷新核实完成：保留 ${kept.length} 路，过滤 ${parsed.channels.length - kept.length} 路失效/不兼容线路`,
              });
              return kept;
            })()
          : compatible;
        set((s) => ({
          sources: s.sources.map((item) =>
            item.id === sourceId
              ? {
                  ...item,
                  channelCount: finalChannels.length,
                  lastUpdated: Date.now(),
                  status: 'ready',
                }
              : item,
          ),
          channels: [
            ...s.channels.filter((ch) => ch.sourceId !== sourceId),
            ...finalChannels,
          ],
        }));
      } catch (err) {
        set((s) => ({
          sources: s.sources.map((item) =>
            item.id === sourceId
              ? {
                  ...item,
                  status: 'error',
                  errorMessage: err instanceof Error ? err.message : '刷新失败',
                }
              : item,
          ),
        }));
      }
      persistNow();
    },

    refreshEpgFromUrl: async (url) => {
      const text = await fetchTextWithMirrors(url);
      const parsed = parseXmltv(text);
      if (parsed.length > 0) {
        set({ epgPrograms: parsed });
        persistNow();
      }
      return parsed.length;
    },

    oneClickRefreshEpg: async () => {
      const enabledEpgUrls = get()
        .sources.filter((s) => s.enabled && s.epgUrl)
        .map((s) => s.epgUrl!);
      const fallbackUrls = [
        ...enabledEpgUrls,
        'https://epg.51zmt.top:8000/e.xml',
        'https://epg.112114.xyz/pp.xml',
      ];
      for (const url of fallbackUrls) {
        try {
          const count = await get().refreshEpgFromUrl(url);
          if (count > 0) return count;
        } catch {
          // try next EPG mirror
        }
      }
      throw new Error('所有 EPG 节点均拉取失败（浏览器预览模式可能受跨域 CORS 限制，Tauri 桌面端可无限制拉取）');
    },

    hydrateLargeData: async () => {
      const [idbChannels, idbEpg] = await Promise.all([
        idbGet<ChannelRoute[]>('channels'),
        idbGet<EpgProgram[]>('epgPrograms'),
      ]);
      if (idbChannels && idbChannels.length > 0) {
        set({ channels: idbChannels });
      }
      if (idbEpg && idbEpg.length > 0) {
        set({ epgPrograms: idbEpg });
      }
    },

    runHealthProbe: async (limit = 100) => {
      if (get().probing) return;
      const enabled = get().getEnabledChannels().slice(0, limit);
      if (enabled.length === 0) return;

      set({ probing: true, probeProgress: { done: 0, total: enabled.length } });
      const ua = get().globalHeaders.userAgent || 'NexusTV/0.3.0';
      const useDevProbe = isDevServerProxyAvailable();

      const results = new Map<string, { health: ChannelRoute['health']; latencyMs: number }>();
      const concurrency = 10;

      for (let i = 0; i < enabled.length; i += concurrency) {
        const batch = enabled.slice(i, i + concurrency);
        await Promise.all(
          batch.map(async (ch) => {
            const t0 = Date.now();
            try {
              if (useDevProbe) {
                const q = new URLSearchParams({
                  url: ch.url,
                  ua: ch.userAgent || ua,
                });
                const res = await fetch(`/api/probe?${q.toString()}`);
                const data = (await res.json()) as {
                  ok: boolean;
                  latencyMs: number;
                };
                results.set(ch.id, {
                  health: !data.ok
                    ? 'offline'
                    : data.latencyMs >= 1800
                      ? 'degraded'
                      : 'healthy',
                  latencyMs: data.latencyMs,
                });
              } else {
                const res = await fetch(ch.url, { method: 'HEAD' });
                const latencyMs = Date.now() - t0;
                results.set(ch.id, {
                  health: res.ok ? (latencyMs >= 1800 ? 'degraded' : 'healthy') : 'offline',
                  latencyMs,
                });
              }
            } catch {
              results.set(ch.id, { health: 'offline', latencyMs: 3500 });
            }
          }),
        );

        set((s) => ({
          probeProgress: {
            done: Math.min(enabled.length, i + batch.length),
            total: enabled.length,
          },
          channels: s.channels.map((ch) => {
            const hit = results.get(ch.id);
            return hit ? { ...ch, health: hit.health, latencyMs: hit.latencyMs } : ch;
          }),
        }));
      }

      set({ probing: false });
      persistNow();
    },

    importSelectedIndexChannels: (selected) => {
      if (selected.length === 0) return;
      const indexSourceId = 'src-public-index';
      set((s) => {
        const hasIndexSrc = s.sources.some((src) => src.id === indexSourceId);
        const existingUrls = new Set(s.channels.map((c) => c.url));
        const fresh = selected
          .filter((c) => !existingUrls.has(c.url))
          .map((c, idx) => ({
            ...c,
            id: `${indexSourceId}-${Date.now()}-${idx}`,
            sourceId: indexSourceId,
            sourceName: '公开索引接入',
          }));
        const nextSources = hasIndexSrc
          ? s.sources.map((src) =>
              src.id === indexSourceId
                ? { ...src, enabled: true, channelCount: src.channelCount + fresh.length, lastUpdated: Date.now() }
                : src,
            )
          : [
              {
                id: indexSourceId,
                name: '公开索引接入',
                type: 'm3u_url' as const,
                enabled: true,
                autoRefreshHours: 24,
                lastUpdated: Date.now(),
                channelCount: fresh.length,
                status: 'ready' as const,
              },
              ...s.sources,
            ];
        return {
          sources: nextSources,
          channels: [...s.channels, ...fresh],
        };
      });
      persistNow();
    },

    updateGlobalHeaders: (patch) => {
      set((s) => ({ globalHeaders: { ...s.globalHeaders, ...patch } }));
      persistNow();
    },

    addCleanerRule: (rule) => {
      set((s) => ({
        cleanerRules: [...s.cleanerRules, { ...rule, id: `rule-${Date.now()}` }],
      }));
      persistNow();
    },

    toggleCleanerRule: (id) => {
      set((s) => ({
        cleanerRules: s.cleanerRules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
      }));
      persistNow();
    },

    removeCleanerRule: (id) => {
      set((s) => ({
        cleanerRules: s.cleanerRules.filter((r) => r.id !== id),
      }));
      persistNow();
    },

    updatePlayerSettings: (patch) => {
      set((s) => ({ playerSettings: { ...s.playerSettings, ...patch } }));
      persistNow();
    },

    addScriptService: (svc) => {
      set((s) => ({
        scriptServices: [
          ...s.scriptServices,
          { ...svc, id: `svc-${Date.now()}`, running: false },
        ],
      }));
      persistNow();
    },

    toggleScriptService: async (id) => {
      const target = get().scriptServices.find((x) => x.id === id);
      if (!target) return;
      if (target.running) {
        await stopScriptServiceNative(id);
      } else {
        const args = target.args.trim() ? target.args.trim().split(/\s+/) : [];
        await startScriptServiceNative({ id, command: target.command, args });
      }
      set((s) => ({
        scriptServices: s.scriptServices.map((x) =>
          x.id === id ? { ...x, running: !x.running } : x,
        ),
      }));
      persistNow();
    },

    removeScriptService: async (id) => {
      await stopScriptServiceNative(id);
      set((s) => ({
        scriptServices: s.scriptServices.filter((x) => x.id !== id),
      }));
      persistNow();
    },

    setPinLock: async (pin) => {
      const salt = Math.random().toString(36).slice(2, 10);
      const hash = await sha256Hex(`${salt}:${pin}`);
      set({ pinHash: hash, pinSalt: salt, pinLocked: false });
      persistNow();
    },

    clearPinLock: () => {
      set({ pinHash: undefined, pinSalt: undefined, pinLocked: false });
      persistNow();
    },

    lockApp: () => {
      if (get().pinHash) set({ pinLocked: true });
    },

    unlockWithPin: async (pin) => {
      const { pinHash, pinSalt } = get();
      if (!pinHash || !pinSalt) {
        set({ pinLocked: false });
        return true;
      }
      const attempt = await sha256Hex(`${pinSalt}:${pin}`);
      if (attempt === pinHash) {
        set({ pinLocked: false });
        return true;
      }
      return false;
    },

    exportBackupJson: () => {
      const s = get();
      return JSON.stringify(
        {
          version: '0.3.0',
          exportedAt: Date.now(),
          sources: s.sources,
          favorites: s.favorites,
          hiddenGroups: s.hiddenGroups,
          cleanerRules: s.cleanerRules,
          playerSettings: s.playerSettings,
          scriptServices: s.scriptServices,
        },
        null,
        2,
      );
    },

    importBackupJson: (jsonText) => {
      const data = JSON.parse(jsonText);
      set((s) => ({
        sources: Array.isArray(data.sources) ? data.sources : s.sources,
        favorites: Array.isArray(data.favorites) ? data.favorites : s.favorites,
        hiddenGroups: Array.isArray(data.hiddenGroups) ? data.hiddenGroups : s.hiddenGroups,
        cleanerRules: Array.isArray(data.cleanerRules) ? data.cleanerRules : s.cleanerRules,
        playerSettings: data.playerSettings
          ? { ...s.playerSettings, ...data.playerSettings }
          : s.playerSettings,
        scriptServices: Array.isArray(data.scriptServices)
          ? data.scriptServices
          : s.scriptServices,
      }));
      persistNow();
    },

    resetDemoData: () => {
      localStorage.removeItem(STORAGE_KEY);
      set({
        sources: DEMO_SOURCES,
        channels: DEMO_CHANNELS,
        epgPrograms: DEMO_EPG,
        favorites: ['cctv-1', 'cctv-5', 'cgtn_doc', '4khdr超高清测试台'],
        hiddenGroups: [],
        preferredRouteByKey: {},
        cleanerRules: DEFAULT_CLEANER_RULES,
        history: [],
        playerSettings: DEFAULT_PLAYER_SETTINGS,
      });
    },
  };
});
