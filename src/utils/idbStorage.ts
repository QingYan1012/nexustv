import type { ChannelRoute, EpgProgram } from '../types/iptv.ts';

const DB_NAME = 'nexustv_db';
const STORE = 'kv';
let dbP: Promise<IDBDatabase> | null = null;

async function gzipBytes(text: string): Promise<Uint8Array> {
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

async function gunzipText(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Response(new Blob([copy]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

function makeDict() {
  const dict: string[] = [''];
  const map = new Map<string, number>([['', 0]]);
  return {
    dict,
    ref: (s?: string) => {
      if (!s) return 0;
      const h = map.get(s);
      if (h !== undefined) return h;
      const id = dict.length;
      dict.push(s);
      map.set(s, id);
      return id;
    },
  };
}

export async function packChannelsCompact(channels: ChannelRoute[]): Promise<Uint8Array> {
  const { dict, ref } = makeDict();
  const rows = channels.map((c) => [
    c.id, ref(c.sourceId), ref(c.sourceName), ref(c.name), ref(c.url), ref(c.tvgId), ref(c.logo),
    ref(c.group), c.channelNumber ?? 0, ref(c.userAgent), ref(c.referrer), ref(c.catchup),
    c.catchupDays ?? 0, ref(c.catchupSource), ref(c.quality), c.bitrateKbps ?? 0,
    c.isVod ? 1 : 0, ref(c.health), c.latencyMs ?? 0,
  ]);
  return gzipBytes(JSON.stringify([1, dict, rows]));
}

export async function unpackChannelsCompact(blob: Uint8Array | ChannelRoute[] | undefined): Promise<ChannelRoute[] | undefined> {
  if (!blob || Array.isArray(blob)) return blob;
  const [, d, rows] = JSON.parse(await gunzipText(blob)) as [number, string[], Array<Array<string | number>>];
  return rows.map((r) => ({
    id: String(r[0]), sourceId: d[+r[1]], sourceName: d[+r[2]], name: d[+r[3]], url: d[+r[4]],
    tvgId: d[+r[5]] || undefined, logo: d[+r[6]] || undefined, group: d[+r[7]] || '未分组',
    channelNumber: +r[8] || undefined, userAgent: d[+r[9]] || undefined, referrer: d[+r[10]] || undefined,
    catchup: (d[+r[11]] || undefined) as ChannelRoute['catchup'], catchupDays: +r[12] || undefined,
    catchupSource: d[+r[13]] || undefined, quality: d[+r[14]] || undefined, bitrateKbps: +r[15] || undefined,
    isVod: r[16] === 1 || undefined, health: (d[+r[17]] || 'unknown') as ChannelRoute['health'], latencyMs: +r[18] || undefined,
  }));
}

export async function packEpgCompact(programs: EpgProgram[]): Promise<Uint8Array> {
  const { dict, ref } = makeDict();
  const baseMin = programs.length ? Math.floor(programs[0].start / 60_000) : 0;
  const rows = programs.map((p) => [
    ref(p.channelId), ref(p.title), ref(p.category),
    Math.floor(p.start / 60_000) - baseMin, Math.max(1, Math.round((p.end - p.start) / 60_000)),
  ]);
  return gzipBytes(JSON.stringify([1, baseMin, dict, rows]));
}

export async function unpackEpgCompact(blob: Uint8Array | EpgProgram[] | undefined): Promise<EpgProgram[] | undefined> {
  if (!blob || Array.isArray(blob)) return blob;
  const [, baseMin, d, rows] = JSON.parse(await gunzipText(blob)) as [number, number, string[], number[][]];
  const now = Date.now();
  return rows.map((r, i) => {
    const start = (baseMin + r[3]) * 60_000;
    const end = start + r[4] * 60_000;
    return { id: `${i + 1}`, channelId: d[r[0]], title: d[r[1]], category: d[r[2]] || undefined, start, end, hasCatchup: end < now };
  });
}

function getDb(): Promise<IDBDatabase> {
  if (!dbP) {
    dbP = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbP = null; reject(req.error); };
    });
  }
  return dbP;
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await getDb();
    return await new Promise((res, rej) => {
      const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      r.onsuccess = () => res(r.result as T | undefined);
      r.onerror = () => rej(r.error);
    });
  } catch { return undefined; }
}

export async function idbSet(key: string, value: unknown): Promise<void> {
  try {
    const db = await getDb();
    await new Promise<void>((res, rej) => {
      const r = db.transaction(STORE, 'readwrite').objectStore(STORE).put(value, key);
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    });
  } catch { /* ignore */ }
}

export async function idbClear(): Promise<void> {
  try {
    const db = await getDb();
    await new Promise<void>((res, rej) => {
      const r = db.transaction(STORE, 'readwrite').objectStore(STORE).clear();
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    });
  } catch { /* ignore */ }
}
