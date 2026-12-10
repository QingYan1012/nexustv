export const LIMITS = Object.freeze({
  MAX_ROUTES_PER_CHANNEL: 20, MAX_VERIFY_ON_IMPORT: 180, PROBE_CONCURRENCY: 64, PROBE_TIMEOUT_MS: 3200,
  PROBE_HOP1_BYTES: 8191, PROBE_HOP2_BYTES: 2047, MAX_CLEANER_REGEX_LEN: 256, MAX_HISTORY_ITEMS: 40,
  MAX_PUBLIC_INDEX_RESULTS: 150, MAX_VOD_IMPORT_ITEMS: 60, PIN_MIN_LEN: 4, PIN_MAX_LEN: 8,
  PIN_MAX_ATTEMPTS: 5, PIN_LOCKOUT_MS: 30_000, OSD_MIN_SEC: 2, OSD_MAX_SEC: 15,
  OSD_MIN_OPACITY: 0.45, OSD_MAX_OPACITY: 0.95, RETRY_MIN_SEC: 3, RETRY_MAX_SEC: 12, RETRY_MAX_COUNT: 6,
  LATENCY_MIN_MS: 600, LATENCY_MAX_MS: 4000, LATENCY_DEFAULT_MS: 2000,
  HLS_MAX_BUFFER_SEC: 8, HLS_MAX_MAX_BUFFER_SEC: 16, HLS_BACK_BUFFER_SEC: 2, HLS_MAX_BUFFER_BYTES: 4 * 1024 * 1024,
  EPG_PAST_RETENTION_MS: 7 * 86_400_000, EPG_FUTURE_HORIZON_MS: 7 * 86_400_000,
});

export const clampNum = (val: number, min: number, max: number, fallback: number): number =>
  Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;

export const isValidPinFormat = (pin: string): boolean =>
  typeof pin === 'string' && pin.length >= LIMITS.PIN_MIN_LEN && pin.length <= LIMITS.PIN_MAX_LEN && !/\s/.test(pin);

export function sanitizeMediaUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s || s.startsWith('-') || /[\r\n\0]/.test(s)) return null;
  return /^(https?|rtmp|rtsp|udp|rtp):\/\/[^\s]+$/i.test(s) ? s : null;
}

export const isTvUserAgent = (ua: string): boolean =>
  /(?:Android.*(?:TV|AFT|BRAVIA|MiBOX|SHIELD|GoogleTV)|SmartTV|SMART-TV|Tizen|Web0S|CrKey)/i.test(ua);

export function createStringInterner(maxSize = 16_384) {
  const pool = new Map<string, string>();
  return (s: string): string => {
    if (!s) return '';
    const hit = pool.get(s);
    if (hit !== undefined) return hit;
    if (pool.size < maxSize) pool.set(s, s);
    return s;
  };
}
