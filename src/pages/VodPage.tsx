import React, { useMemo, useState } from 'react';
import { Film, Play, Search, Star } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { UI, type ChannelRoute, type MergedChannel } from '../types/iptv';

interface VodItem {
  id: string; title: string; year: number; category: '电影' | '剧集' | '纪录片';
  rating: string; duration: string; poster: string; streamUrl: string; summary: string;
}

const DEMO_VOD: VodItem[] = [
  { id: 'vod-1', title: 'Big Buck Bunny (4K 演示)', year: 2025, category: '电影', rating: '8.9', duration: '10m', poster: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=600&q=75', streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', summary: '开源 4K 高帧率动画测试片源，支持自适应码率与倍速播放。' },
  { id: 'vod-2', title: 'Sintel 龙之传说 (HDR)', year: 2024, category: '电影', rating: '9.2', duration: '15m', poster: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=75', streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8', summary: 'Blender 基金会奇幻短片，展示暗场细节与环绕声轨。' },
  { id: 'vod-3', title: '深海蓝星纪录片 S01', year: 2026, category: '纪录片', rating: '9.5', duration: '45m', poster: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=600&q=75', streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8', summary: '探索地球海洋深处的奇异生态与洋流系统。' },
  { id: 'vod-4', title: '未来都市建筑志 S02', year: 2026, category: '剧集', rating: '8.7', duration: '8 集', poster: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=75', streamUrl: 'https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8', summary: '从东京到北欧，记录下一代低碳垂直城市的设计理念。' },
];

export const VodPage: React.FC = () => {
  const channels = useAppStore((s) => s.channels);
  const playChannel = useAppStore((s) => s.playChannel);
  const [cat, setCat] = useState<'全部' | VodItem['category']>('全部');
  const [query, setQuery] = useState('');
  const [size, setSize] = useState<'M' | 'L' | 'XL'>('L');

  const allItems = useMemo(() => [
    ...DEMO_VOD,
    ...channels.filter((c) => c.isVod).slice(0, 60).map((c): VodItem => ({
      id: c.id, title: c.name, year: 2026, category: '电影', rating: 'HD',
      duration: c.sourceName, poster: c.logo || DEMO_VOD[0].poster, streamUrl: c.url, summary: `${c.group} · ${c.sourceName}`,
    })),
  ], [channels]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((v) => (cat === '全部' || v.category === cat) && (!q || v.title.toLowerCase().includes(q)));
  }, [allItems, cat, query]);

  const startVod = (v: VodItem) => {
    const route: ChannelRoute = { id: v.id, sourceId: 'vod', sourceName: '影视点播', name: v.title, url: v.streamUrl, group: v.category, health: 'healthy' };
    const merged: MergedChannel = { key: v.id, displayName: v.title, primary: route, routes: [route], qualities: ['4K'], logoCandidates: [v.poster], group: v.category, isFavorite: false, searchKey: v.title.toLowerCase() };
    playChannel(merged, route);
  };

  const gridCols = size === 'M' ? 'sm:grid-cols-3 lg:grid-cols-5' : size === 'L' ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['全部', '电影', '剧集', '纪录片'] as const).map((c) => (
            <button key={c} onClick={() => setCat(c)} className={UI.pill(cat === c)}>{c}</button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索片库..." className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-3 pl-8 text-xs focus:outline-none" />
          </div>
          {(['M', 'L', 'XL'] as const).map((s) => (
            <button key={s} onClick={() => setSize(s)} className={`rounded-lg px-2 py-1 text-xs ${size === s ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'}`}>{s}</button>
          ))}
        </div>
      </div>
      <div className={`grid gap-4 ${gridCols}`}>
        {filtered.map((item) => (
          <div key={item.id} className="glass-panel group flex flex-col overflow-hidden rounded-3xl">
            <div className="relative aspect-[16/10] overflow-hidden bg-slate-900">
              <img src={item.poster} alt={item.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-amber-400"><Star className="h-3 w-3" fill="currentColor" /> {item.rating}</span>
            </div>
            <div className="flex flex-1 flex-col justify-between p-4">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]"><Film className="h-3 w-3 text-blue-400" /> {item.category} · {item.year} · {item.duration}</div>
                <h3 className="mt-1 text-sm font-bold">{item.title}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{item.summary}</p>
              </div>
              <button onClick={() => startVod(item)} className={`${UI.btnPrimary} mt-3 w-full`}><Play className="h-3.5 w-3.5" fill="currentColor" /> 立即点播</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
