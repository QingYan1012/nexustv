import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Command, Moon, Play, Search, Settings, Sun, Tv, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const CommandPalette: React.FC = () => {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const getMergedChannels = useAppStore((s) => s.getMergedChannels);
  const getCurrentProgram = useAppStore((s) => s.getCurrentProgram);
  const playChannel = useAppStore((s) => s.playChannel);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const toggleTvMode = useAppStore((s) => s.toggleTvMode);

  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const channels = useMemo(() => {
    const all = getMergedChannels();
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 8);
    return all
      .filter((ch) => {
        const prog = getCurrentProgram(ch.primary);
        return (
          ch.displayName.toLowerCase().includes(q) ||
          ch.group.toLowerCase().includes(q) ||
          (prog?.title.toLowerCase().includes(q) ?? false)
        );
      })
      .slice(0, 10);
  }, [query, getMergedChannels, getCurrentProgram, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="glass-panel w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Search className="h-5 w-5 text-blue-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索频道、当前节目、分组或快速指令..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            onClick={() => setOpen(false)}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            频道与正在播出
          </div>
          {channels.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-[var(--text-muted)]">
              未找到匹配的频道或节目
            </div>
          ) : (
            channels.map((ch) => {
              const prog = getCurrentProgram(ch.primary);
              return (
                <button
                  key={ch.key}
                  onClick={() => {
                    playChannel(ch);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-blue-500/15"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-xs font-bold text-blue-400">
                      {ch.displayName.slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {ch.displayName}
                        </span>
                        <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                          {ch.group}
                        </span>
                        {ch.routes.length > 1 && (
                          <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
                            {ch.routes.length} 路
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        {prog ? `正在播出: ${prog.title}` : '暂无 EPG 节目信息'}
                      </p>
                    </div>
                  </div>
                  <Play className="h-4 w-4 shrink-0 text-blue-400" />
                </button>
              );
            })
          )}

          <div className="mt-2 border-t border-[var(--border-subtle)] px-2.5 pt-2.5 pb-1 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            快捷操作
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-1">
            <button
              onClick={() => {
                setActiveTab('guide');
                setOpen(false);
              }}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Calendar className="h-4 w-4 text-cyan-400" /> 打开 TiviMate 节目单
            </button>
            <button
              onClick={() => {
                setTheme(theme === 'dark' ? 'light' : 'dark');
                setOpen(false);
              }}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-blue-400" />}
              切换深/浅色主题
            </button>
            <button
              onClick={() => {
                toggleTvMode();
                setOpen(false);
              }}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Tv className="h-4 w-4 text-emerald-400" /> 切换 TV 遥控器焦点模式
            </button>
            <button
              onClick={() => {
                setActiveTab('settings');
                setOpen(false);
              }}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Settings className="h-4 w-4 text-slate-400" /> 进入系统设置
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" /> Ctrl / Cmd + K 快速唤起
          </span>
          <span>ESC 关闭</span>
        </div>
      </div>
    </div>
  );
};
