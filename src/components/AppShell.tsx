import React, { useState } from 'react';
import { CalendarRange, Database, Film, Home, Lock, MonitorPlay, Moon, PanelLeftClose, PanelLeftOpen, Radio, Search, Settings, Smartphone, Sun, Tv } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store/useAppStore';
import type { NavTab } from '../types/iptv';
import { NexusLogo } from './NexusLogo';
import { RemoteModal } from './RemoteModal';

const DESKTOP_NAV: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'home', label: '发现概览', icon: Home },
  { id: 'live', label: '直播电视', icon: Tv },
  { id: 'guide', label: '电子节目单', icon: CalendarRange },
  { id: 'vod', label: '影视点播', icon: Film },
  { id: 'official', label: '官方直播', icon: Radio },
  { id: 'sources', label: '订阅与服务', icon: Database },
  { id: 'settings', label: '系统设置', icon: Settings },
];

const MOBILE_NAV: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'home', label: '首页', icon: Home },
  { id: 'live', label: '直播', icon: Tv },
  { id: 'guide', label: '指南', icon: CalendarRange },
  { id: 'official', label: '央视频', icon: Radio },
  { id: 'sources', label: '订阅', icon: Database },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeTab, setActiveTab, sidebarCompact, toggleSidebarCompact, theme, setTheme, tvMode, toggleTvMode, setCommandPaletteOpen, pinHash, lockApp } =
    useAppStore(
      useShallow((s) => ({
        activeTab: s.activeTab, setActiveTab: s.setActiveTab, sidebarCompact: s.sidebarCompact, toggleSidebarCompact: s.toggleSidebarCompact,
        theme: s.theme, setTheme: s.setTheme, tvMode: s.tvMode, toggleTvMode: s.toggleTvMode,
        setCommandPaletteOpen: s.setCommandPaletteOpen, pinHash: s.pinHash, lockApp: s.lockApp,
      })),
    );
  const [remoteOpen, setRemoteOpen] = useState(false);
  const currentTitle = DESKTOP_NAV.find((n) => n.id === activeTab)?.label ?? 'NexusTV';

  return (
    <div className="flex min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <aside className={`hidden shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all md:flex ${sidebarCompact ? 'w-20' : 'w-60'}`}>
        <div className="flex h-16 items-center justify-between px-4">
          <NexusLogo size={32} compact={sidebarCompact} />
          <button onClick={toggleSidebarCompact} className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]" title="折叠侧栏">
            {sidebarCompact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-2">
          {DESKTOP_NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                activeTab === id ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!sidebarCompact && <span className="truncate">{label}</span>}
            </button>
          ))}
        </nav>
        <div className="space-y-1.5 border-t border-[var(--border-subtle)] p-3">
          <button onClick={() => setRemoteOpen(true)} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
            <Smartphone className="h-4 w-4 shrink-0 text-cyan-400" />
            {!sidebarCompact && <span>手机扫码遥控</span>}
          </button>
          {pinHash && (
            <button onClick={lockApp} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
              <Lock className="h-4 w-4 shrink-0 text-amber-400" />
              {!sidebarCompact && <span>立即锁定应用</span>}
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }} className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-glass)] backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="md:hidden"><NexusLogo size={28} showWordmark={false} /></div>
              <h1 className="truncate text-sm font-bold sm:text-base">{currentTitle}</h1>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button onClick={() => setCommandPaletteOpen(true)} className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-blue-500/40 sm:px-3.5" title="全局搜索 (Ctrl+K)">
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">搜索频道 / 节目...</span>
                <kbd className="hidden rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] lg:inline">Ctrl K</kbd>
              </button>
              <button onClick={toggleTvMode} className={`rounded-full p-2 ${tvMode ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`} title="TV 遥控模式">
                <MonitorPlay className="h-4 w-4" />
              </button>
              <button onClick={() => setActiveTab('settings')} className={`rounded-full p-2 md:hidden ${activeTab === 'settings' ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`} title="设置">
                <Settings className="h-4 w-4" />
              </button>
              <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="rounded-full bg-[var(--bg-elevated)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]" title="切换主题">
                {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
              </button>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-x-hidden px-3 py-4 pb-24 sm:px-6 md:pb-8">{children}</main>
      </div>

      <nav style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }} className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface-glass)] backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-5 px-1 py-1.5">
          {MOBILE_NAV.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setActiveTab(id)} className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium ${activeTab === id ? 'bg-blue-600/15 text-blue-400' : 'text-[var(--text-muted)]'}`}>
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>
      <RemoteModal open={remoteOpen} onClose={() => setRemoteOpen(false)} />
    </div>
  );
};
