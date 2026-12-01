import React, { useState } from 'react';
import { Check, Download, Globe, Link2, Search, X } from 'lucide-react';
import { PUBLIC_INDEX_PRESETS } from '../data/presets';
import { useAppStore } from '../store/useAppStore';
import type { ChannelRoute } from '../types/iptv';
import { extractPlaylistLinksFromHtml } from '../utils/indexExtractor';
import { fetchTextWithMirrors, parseM3U } from '../utils/m3uParser';

interface PublicIndexModalProps {
  open: boolean;
  onClose: () => void;
}

export const PublicIndexModal: React.FC<PublicIndexModalProps> = ({ open, onClose }) => {
  const importSelectedIndexChannels = useAppStore((s) => s.importSelectedIndexChannels);

  const [indexUrl, setIndexUrl] = useState(PUBLIC_INDEX_PRESETS[0].url);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractedLinks, setExtractedLinks] = useState<string[]>([]);
  const [results, setResults] = useState<ChannelRoute[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  if (!open) return null;

  const searchFromPlaylist = async (targetUrl: string) => {
    setLoading(true);
    setError(null);
    setSelectedIds(new Set());
    try {
      const text = await fetchTextWithMirrors(targetUrl);
      const trimmed = text.trimStart();
      // 如果是 HTML 索引页（如 51zmt / lqtv），自动提取其中的 .m3u/.m3u8/.txt 链接
      if (trimmed.startsWith('<!') || trimmed.toLowerCase().startsWith('<html')) {
        const links = extractPlaylistLinksFromHtml(text, targetUrl);
        setExtractedLinks(links);
        setResults([]);
        if (links.length === 0) {
          setError('未在该网页中提取到 .m3u / .m3u8 / .txt 订阅链接');
        }
        return;
      }

      setExtractedLinks([]);
      const parsed = parseM3U(text, 'public-index', '公开索引');
      const q = query.trim().toLowerCase();
      const matched = q
        ? parsed.channels.filter(
            (c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
          )
        : parsed.channels.slice(0, 80);
      setResults(matched.slice(0, 100));
      if (matched.length === 0) setError('该索引下未找到匹配的频道名');
    } catch (err) {
      setError(err instanceof Error ? err.message : '索引拉取失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indexUrl.trim()) return;
    await searchFromPlaylist(indexUrl.trim());
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleImport = () => {
    const picked = results.filter((r) => selectedIds.has(r.id));
    importSelectedIndexChannels(picked);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl p-5 shadow-2xl md:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-lg font-bold">按台名搜公开索引（含网页抓链）</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mb-4 text-xs text-[var(--text-muted)]">
          已集成 <code>streamtv-sources/index_pages.txt</code> 规则：支持 M3U/TXT 直链搜索，以及 <code>51zmt / LQTV</code> 等网页自动提取订阅链接后筛选接入。
        </p>

        <form onSubmit={handleSearch} className="space-y-3">
          <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
            {PUBLIC_INDEX_PRESETS.map((p) => (
              <button
                type="button"
                key={p.url}
                onClick={() => setIndexUrl(p.url)}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-medium transition ${
                  indexUrl === p.url
                    ? 'bg-rose-500 text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {indexUrl === p.url && <Check className="h-3 w-3" />}
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
            <Globe className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <input
              value={indexUrl}
              onChange={(e) => setIndexUrl(e.target.value)}
              placeholder="输入公开 M3U / TXT 或网页索引地址..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>

          <div className="flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入台名关键字（如 CCTV / 翡翠 / NHK，留空加载前 80 条）"
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-60"
            >
              <Search className="h-3.5 w-3.5" /> {loading ? '解析中...' : '抓取 / 搜索'}
            </button>
          </div>
        </form>

        {error && <p className="mt-3 text-xs text-red-400">{error}</p>}

        {/* Extracted links from HTML index pages */}
        {extractedLinks.length > 0 && (
          <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
            <div className="mb-2 text-xs font-semibold text-cyan-400">
              从网页提取到 {extractedLinks.length} 条订阅链接（点击直接解析）：
            </div>
            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {extractedLinks.map((link) => (
                <button
                  key={link}
                  type="button"
                  onClick={() => {
                    setIndexUrl(link);
                    void searchFromPlaylist(link);
                  }}
                  className="inline-flex max-w-xs items-center gap-1.5 truncate rounded-lg bg-black/25 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-blue-600/30"
                >
                  <Link2 className="h-3 w-3 shrink-0 text-blue-400" />
                  <span className="truncate">{link}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {results.map((ch) => {
            const checked = selectedIds.has(ch.id);
            return (
              <label
                key={ch.id}
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                  checked
                    ? 'border-blue-500/50 bg-blue-500/15'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(ch.id)}
                    className="accent-blue-500"
                  />
                  <span className="truncate font-semibold">{ch.name}</span>
                  <span className="shrink-0 rounded bg-black/20 px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                    {ch.group}
                  </span>
                </div>
                <span className="ml-2 max-w-[200px] truncate text-[10px] text-[var(--text-muted)]">
                  {ch.url}
                </span>
              </label>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
          <button
            onClick={onClose}
            className="rounded-xl bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
          >
            关闭
          </button>
          <button
            disabled={selectedIds.size === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> 接入所选 ({selectedIds.size})
          </button>
        </div>
      </div>
    </div>
  );
};
