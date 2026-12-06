import React, { useEffect, useMemo, useState } from 'react';
import { Play, Search, Sparkles } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store/useAppStore';

export const CommandPalette: React.FC = () => {
  const { open, setOpen, getMergedChannels, getCurrentProgram, playChannel } = useAppStore(
    useShallow((s) => ({
      open: s.commandPaletteOpen, setOpen: s.setCommandPaletteOpen, getMergedChannels: s.getMergedChannels,
      getCurrentProgram: s.getCurrentProgram, playChannel: s.playChannel,
      ch: s.channels, src: s.sources, fav: s.favorites, rules: s.cleanerRules,
    })),
  );
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const merged = getMergedChannels();
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return merged.slice(0, 24);
    const out = [];
    for (let i = 0; i < merged.length && out.length < 40; i++) {
      const m = merged[i];
      if (m.searchKey.includes(q) || getCurrentProgram(m.primary)?.title.toLowerCase().includes(q)) out.push(m);
    }
    return out;
  }, [merged, query, getCurrentProgram]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/70 px-4 pt-16 backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div className="glass-panel w-full max-w-xl overflow-hidden rounded-3xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Search className="h-4 w-4 text-blue-400" />
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="毫秒级全局搜索频道、分组或正在播出的节目 (Ctrl+K)..." className="w-full bg-transparent text-sm text-[var(--text-primary)] focus:outline-none" />
          <kbd className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">ESC</kbd>
        </div>
        <div className="max-h-96 overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--text-muted)]">未匹配到相关频道或节目</p>
          ) : (
            results.map((ch) => {
              const prog = getCurrentProgram(ch.primary);
              return (
                <button key={ch.key} onClick={() => { playChannel(ch); setOpen(false); }} className="flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-[var(--bg-hover)]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold">{ch.displayName}</span>
                      <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-400">{ch.group}</span>
                      {ch.routes.length > 1 && <span className="inline-flex items-center gap-0.5 text-[10px] text-cyan-400"><Sparkles className="h-2.5 w-2.5" />{ch.routes.length}路</span>}
                    </div>
                    {prog && <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">正在播出：{prog.title}</p>}
                  </div>
                  <Play className="h-4 w-4 shrink-0 text-blue-400" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
