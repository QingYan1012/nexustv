import React, { useMemo, useState } from 'react';
import { Film, Play, Search, Star } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

interface VodItem {
  id: string;
  title: string;
  year: number;
  category: '电影' | '剧集' | '纪录片';
  rating: string;
  duration: string;
  poster: string;
  streamUrl: string;
  summary: string;
}

const DEMO_VOD: VodItem[] = [
  {
    id: 'vod-1',
    title: 'Big Buck Bunny (4K 演示)',
    year: 2025,
    category: '电影',
    rating: '8.9',
    duration: '10m',
    poster: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=600&q=75',
    streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    summary: '开源 4K 高帧率动画测试片源，支持自适应码率与倍速播放。',
  },
  {
    id: 'vod-2',
    title: 'Sintel 龙之传说 (HDR)',
    year: 2024,
    category: '电影',
    rating: '9.2',
    duration: '15m',
    poster: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=75',
    streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
    summary: 'Blender 基金会奇幻短片，展示暗场细节与环绕声轨。',
  },
  {
    id: 'vod-3',
    title: '深海蓝星纪录片 S01',
    year: 2026,
    category: '纪录片',
    rating: '9.5',
    duration: '45m',
    poster: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=600&q=75',
    streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    summary: '探索地球海洋深处的奇异生态与洋流系统。',
  },
  {
    id: 'vod-4',
    title: '未来都市建筑志 S02',
    year: 2026,
    category: '剧集',
    rating: '8.7',
    duration: '8 集',
    poster: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=75',
    streamUrl: 'https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8',
    summary: '从东京到北欧，记录下一代低碳垂直城市的设计理念。',
  },
];

type CoverSize = 'M' | 'L' | 'XL';

export const VodPage: React.FC = () => {
  const playChannel = useAppStore((s) => s.playChannel);
  const [category, setCategory] = useState<'全部' | '电影' | '剧集' | '纪录片'>('全部');
  const [coverSize, setCoverSize] = useState<CoverSize>('L');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_VOD.filter((v) => {
      if (category !== '全部' && v.category !== category) return false;
      if (q && !v.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, query]);

  const gridCols =
    coverSize === 'XL'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
      : coverSize === 'L'
        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
        : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6';

  const handlePlayVod = (vod: VodItem) => {
    const route = {
      id: vod.id,
      sourceId: 'vod-library',
      sourceName: 'VOD 点播库',
      name: vod.title,
      url: vod.streamUrl,
      group: vod.category,
      quality: '4K',
      health: 'healthy' as const,
      previewImage: vod.poster,
    };
    playChannel({
      key: vod.id,
      displayName: vod.title,
      primary: route,
      routes: [route],
      qualities: ['4K'],
      logoCandidates: [],
      group: vod.category,
      isFavorite: false,
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['全部', '电影', '剧集', '纪录片'] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                category === cat
                  ? 'bg-blue-600 text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索电影或剧集..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pr-3 pl-9 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* IPTVnator Cover Size Toggle (M / L / XL) */}
          <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-xs">
            {(['M', 'L', 'XL'] as const).map((sz) => (
              <button
                key={sz}
                onClick={() => setCoverSize(sz)}
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  coverSize === sz
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={`grid gap-4 ${gridCols}`}>
        {items.map((vod) => (
          <div
            key={vod.id}
            onClick={() => handlePlayVod(vod)}
            className="group cursor-pointer overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition hover:-translate-y-1 hover:border-blue-500/40 hover:shadow-xl"
          >
            <div className="relative aspect-[3/4] bg-slate-900">
              <img
                src={vod.poster}
                alt={vod.title}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/20" />
              <div className="absolute top-2.5 left-2.5 flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-amber-300 backdrop-blur">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {vod.rating}
              </div>
              <div className="absolute top-2.5 right-2.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] text-white backdrop-blur">
                {vod.duration}
              </div>
              <button className="absolute right-3 bottom-3 rounded-full bg-blue-600 p-2.5 text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                <Play className="h-4 w-4 fill-current" />
              </button>
            </div>
            <div className="p-3">
              <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                <Film className="h-3 w-3" /> {vod.category} · {vod.year}
              </div>
              <h3 className="mt-1 truncate text-sm font-bold">{vod.title}</h3>
              <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-muted)]">{vod.summary}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
