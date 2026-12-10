export type SourceType = 'm3u_url' | 'm3u_file' | 'xtream' | 'stalker';
export type SourceTier = 1 | 2 | 3;
export type HealthStatus = 'healthy' | 'degraded' | 'offline' | 'unknown';
export type CatchupType = 'default' | 'append' | 'shift' | 'flussonic' | 'none';
export type NavTab = 'home' | 'live' | 'guide' | 'vod' | 'official' | 'sources' | 'settings';
export type LiveViewMode = 'list' | 'grid' | 'merged';
export type ThemeMode = 'dark' | 'light' | 'system';
export type NetworkRegion = 'auto' | 'cn' | 'overseas';
export type FsrFilterMode = 'off' | 'fsr' | 'deinterlace';

export const UI = {
  input: 'w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none',
  btnPrimary: 'inline-flex items-center justify-center gap-1.5 rounded-2xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50',
  btnGhost: 'inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-hover)]',
  pill: (active: boolean) => `rounded-xl px-3 py-1.5 text-xs font-medium transition ${active ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`,
} as const;

export interface ScriptServiceItem { id: string; name: string; command: string; args: string; port: number; lanEnabled: boolean; running: boolean; playlistEndpoint: string; }
export interface ScheduledRecording { id: string; channelKey: string; channelName: string; url: string; title: string; start: number; end: number; status: 'pending' | 'recording' | 'done'; savedPath?: string; }
export interface ChannelRoute {
  id: string; sourceId: string; sourceName: string; sourceTier?: SourceTier; name: string; url: string;
  tvgId?: string; tvgName?: string; logo?: string; group: string; channelNumber?: number;
  userAgent?: string; referrer?: string; catchup?: CatchupType; catchupDays?: number;
  catchupSource?: string; quality?: string; bitrateKbps?: number; isVod?: boolean;
  health: HealthStatus; latencyMs?: number; previewImage?: string;
}
export interface MergedChannel { key: string; displayName: string; primary: ChannelRoute; routes: ChannelRoute[]; qualities: string[]; logoCandidates: string[]; group: string; isFavorite: boolean; searchKey: string; }
export interface EpgProgram { id: string; channelId: string; title: string; description?: string; category?: string; start: number; end: number; hasCatchup?: boolean; }
export interface PlaylistSource {
  id: string; name: string; type: SourceType; tier?: SourceTier; url?: string;
  xtreamHost?: string; xtreamUsername?: string; xtreamPassword?: string; epgUrl?: string;
  enabled: boolean; autoRefreshHours: number; lastUpdated?: number; channelCount: number;
  status: 'idle' | 'syncing' | 'ready' | 'error'; errorMessage?: string;
}
export interface NameCleanerRule { id: string; pattern: string; replacement: string; isRegex: boolean; enabled: boolean; }
export interface WatchHistoryItem { channelKey: string; channelName: string; logo?: string; group: string; routeId: string; watchedAt: number; programTitle?: string; }
export interface GlobalHeadersConfig { userAgent: string; customHeaders: string; }
export interface PlayerSettings {
  osdTimeoutSec: number; osdOpacity: number; showChannelNumbers: boolean; showGuidePreview: boolean;
  enableLiveCardPreview: boolean; playbackSpeed: number; volume: number; muted: boolean;
  retryDelaySec: number; maxRetriesPerRoute: number; fsrMode?: FsrFilterMode; udpxyBase?: string; filterAds?: boolean; maxLatencyMs?: number;
}
