export type SourceType = 'm3u_url' | 'm3u_file' | 'xtream' | 'stalker';

export type HealthStatus = 'healthy' | 'degraded' | 'offline' | 'unknown';

export type CatchupType = 'default' | 'append' | 'shift' | 'none';

export type NavTab = 'home' | 'live' | 'guide' | 'vod' | 'official' | 'sources' | 'settings';

export interface ScriptServiceItem {
  id: string;
  name: string;
  command: string;
  args: string;
  port: number;
  lanEnabled: boolean;
  running: boolean;
  playlistEndpoint: string;
}

export type LiveViewMode = 'list' | 'grid' | 'merged';

export type ThemeMode = 'dark' | 'light' | 'system';

export type NetworkRegion = 'auto' | 'cn' | 'overseas';

export interface ChannelRoute {
  id: string;
  sourceId: string;
  sourceName: string;
  name: string;
  url: string;
  tvgId?: string;
  tvgName?: string;
  logo?: string;
  group: string;
  channelNumber?: number;
  userAgent?: string;
  referrer?: string;
  catchup?: CatchupType;
  catchupDays?: number;
  catchupSource?: string;
  quality?: string;
  health: HealthStatus;
  latencyMs?: number;
  previewImage?: string;
}

export interface MergedChannel {
  key: string;
  displayName: string;
  primary: ChannelRoute;
  routes: ChannelRoute[];
  qualities: string[];
  logoCandidates: string[];
  group: string;
  isFavorite: boolean;
}

export interface EpgProgram {
  id: string;
  channelId: string;
  title: string;
  description?: string;
  category?: string;
  start: number; // epoch ms
  end: number;   // epoch ms
  hasCatchup?: boolean;
}

export interface PlaylistSource {
  id: string;
  name: string;
  type: SourceType;
  url?: string;
  xtreamHost?: string;
  xtreamUsername?: string;
  xtreamPassword?: string;
  epgUrl?: string;
  enabled: boolean;
  autoRefreshHours: number;
  lastUpdated?: number;
  channelCount: number;
  status: 'idle' | 'syncing' | 'ready' | 'error';
  errorMessage?: string;
}

export interface NameCleanerRule {
  id: string;
  pattern: string;
  replacement: string;
  isRegex: boolean;
  enabled: boolean;
}

export interface WatchHistoryItem {
  channelKey: string;
  channelName: string;
  logo?: string;
  group: string;
  routeId: string;
  watchedAt: number;
  programTitle?: string;
}

export interface GlobalHeadersConfig {
  userAgent: string;
  customHeaders: string; // "Key: Value" per line
}

export interface PlayerSettings {
  osdTimeoutSec: number;
  osdOpacity: number; // 0.45 - 0.95
  showChannelNumbers: boolean;
  showGuidePreview: boolean;
  enableLiveCardPreview: boolean;
  playbackSpeed: number;
  volume: number;
  muted: boolean;
  retryDelaySec: number; // 3 - 10s
  maxRetriesPerRoute: number; // default 3
}
