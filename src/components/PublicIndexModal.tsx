import React, { useState } from 'react';
import { Check, Download, Globe, Link2, Search } from 'lucide-react';
import { PUBLIC_INDEX_PRESETS } from '../data/presets';
import { useAppStore } from '../store/useAppStore';
import { UI, type ChannelRoute } from '../types/iptv';
import { extractPlaylistLinksFromHtml } from '../utils/indexExtractor';
import { fetchTextWithMirrors, parseM3U } from '../utils/m3uParser';
import { Modal } from './Modal';

export const PublicIndexModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const importSelectedIndexChannels = useAppStore((s) => s.importSelectedIndexChannels);
  const [indexUrl, setIndexUrl] = useState(PUBLIC_INDEX_PRESETS[0].url);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractedLinks, setExtractedLinks] = useState<string[]>([]);
  const [results, setResults] = useState<ChannelRoute[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const searchFromPlaylist = async (targetUrl: string) => {
    setLoading(true);
    setError(null);
    setSelectedIds(new Set());
    try {
      const text = await fetchTextWithMirrors(targetUrl);
      const t = text.trimStart();
      if (t.startsWith('<!') || t.toLowerCase().startsWith('<html')) {
        const links = extractPlaylistLinksFromHtml(text, targetUrl);
        setExtractedLinks(links);
        setResults([]);
        if (!links.length) setError('未在该网页中提取到 .m3u / .m3u8 / .txt 订阅链接');
        return;
      }
      setExtractedLinks([]);
      const parsed = parseM3U(text, 'public-index', '公开索引');
      const q = query.trim().toLowerCase();
      const matched = q ? parsed.channels.filter((c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)) : parsed.channels;
      setResults(matched.slice(0, 150));
      if (!matched.length) setError('未找到匹配台名的频道');
    } catch (err) {
      setError(err instanceof Error ? err.message : '抓取索引失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-2xl" title={<><Globe className="h-5 w-5 text-pink-400" /><span>按台名检索公开直播源索引</span></>}>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {PUBLIC_INDEX_PRESETS.map((p) => (
          <button key={p.url} onClick={() => setIndexUrl(p.url)} className={UI.pill(indexUrl === p.url)}>{p.label}</button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_180px_auto]">
        <input value={indexUrl} onChange={(e) => setIndexUrl(e.target.value)} placeholder="公开 M3U / HTML 索引地址" className={UI.input} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="台名关键词 (如 CCTV)" className={UI.input} />
        <button onClick={() => searchFromPlaylist(indexUrl)} disabled={loading} className={UI.btnPrimary}>
          <Search className="h-3.5 w-3.5" /> {loading ? '检索中...' : '抓取检索'}
        </button>
      </div>
      {error && <p className="mt-2.5 text-xs text-red-400">{error}</p>}
      {extractedLinks.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <div className="text-xs font-semibold">检测到网页内嵌订阅源（点击继续解析）：</div>
          {extractedLinks.map((lnk) => (
            <button key={lnk} onClick={() => { setIndexUrl(lnk); void searchFromPlaylist(lnk); }} className="flex w-full items-center gap-2 truncate rounded-lg px-2 py-1.5 text-left text-xs text-blue-400 hover:bg-[var(--bg-hover)]">
              <Link2 className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{lnk}</span>
            </button>
          ))}
        </div>
      )}
      {results.length > 0 && (
        <>
          <div className="mt-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>匹配前 {results.length} 条结果（已选 {selectedIds.size} 条）</span>
            <div className="flex gap-2">
              <button onClick={() => setSelectedIds(new Set(results.map((r) => r.id)))} className="text-blue-400 hover:underline">全选</button>
              <button onClick={() => { importSelectedIndexChannels(results.filter((r) => selectedIds.has(r.id))); onClose(); }} disabled={!selectedIds.size} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white disabled:opacity-40">
                <Download className="h-3.5 w-3.5" /> 导入所选
              </button>
            </div>
          </div>
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
            {results.map((r) => {
              const checked = selectedIds.has(r.id);
              return (
                <button
                  key={r.id}
                  onClick={() => { const n = new Set(selectedIds); if (checked) n.delete(r.id); else n.add(r.id); setSelectedIds(n); }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${checked ? 'bg-blue-600/20 ring-1 ring-blue-500/50' : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'}`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-medium">{r.name}</div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">{r.group} · {r.url}</div>
                  </div>
                  {checked && <Check className="h-4 w-4 shrink-0 text-blue-400" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
};
