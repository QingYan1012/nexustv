import React, { useState } from 'react';
import { CalendarRange, Compass, Database, Film, Lock, MonitorPlay, Moon, PanelLeftClose, PanelLeftOpen, Radio, RefreshCw, Search, Settings, Smartphone, Sun, Tv } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { NavTab } from '../types/iptv';
import { NexusLogo, RemoteModal } from './Overlays';

const DESKTOP_NAV: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'live', label: '直播频道', icon: Tv }, { id: 'guide', label: '电子节目单', icon: CalendarRange },
  { id: 'official', label: '央视频直连', icon: Radio }, { id: 'vod', label: '影视点播', icon: Film },
  { id: 'home', label: '发现概览', icon: Compass }, { id: 'sources', label: '订阅与服务', icon: Database }, { id: 'settings', label: '系统设置', icon: Settings },
];

const MOBILE_NAV: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'live', label: '频道', icon: Tv }, { id: 'guide', label: '节目单', icon: CalendarRange },
  { id: 'official', label: '央视频', icon: Radio }, { id: 'home', label: '概览', icon: Compass }, { id: 'sources', label: '订阅', icon: Database },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeTab, setActiveTab, sidebarCompact, toggleSidebarCompact, theme, setTheme, tvMode, toggleTvMode, setCommandPaletteOpen, pinHash, lockApp, syncingAll, syncAllSourcesAndEpg } = useAppStore();
  const [remoteOpen, setRemoteOpen] = useState(false);
  const currentTitle = DESKTOP_NAV.find((n) => n.id === activeTab)?.label ?? 'NexusTV';
  const isNativeAndroid = typeof window !== 'undefined' && 'NexusAndroid' in window;

  return (
    <div className="flex min-h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <aside className={`phone-landscape-rail hidden shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all md:flex ${sidebarCompact ? 'w-20' : 'w-56'}`}>
        <div className="phone-landscape-hide flex h-14 items-center justify-between px-3.5">
          <NexusLogo size={30} compact={sidebarCompact} />
          <button onClick={toggleSidebarCompact} className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]" title="折叠侧栏">{sidebarCompact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-2">
          {DESKTOP_NAV.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setActiveTab(id)} title={label} className={`flex w-full items-center justify-center gap-3 rounded-2xl px-2.5 py-2.5 text-sm font-medium transition md:justify-start md:px-3.5 ${activeTab === id ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}`}>
              <Icon className="h-4 w-4 shrink-0" />
              {!sidebarCompact && <span className="phone-landscape-hide truncate">{label}</span>}
            </button>
          ))}
        </nav>
        <div className="phone-landscape-hide space-y-1 border-t border-[var(--border-subtle)] p-2.5">
          <button onClick={() => setRemoteOpen(true)} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"><Smartphone className="h-4 w-4 shrink-0 text-cyan-400" />{!sidebarCompact && <span>手机扫码遥控</span>}</button>
          {pinHash && <button onClick={lockApp} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"><Lock className="h-4 w-4 shrink-0 text-amber-400" />{!sidebarCompact && <span>立即锁定</span>}</button>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col" style={isNativeAndroid ? undefined : { paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
        <header style={isNativeAndroid ? undefined : { paddingTop: 'env(safe-area-inset-top, 0px)' }} className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-glass)] backdrop-blur-xl">
          <div className="phone-landscape-header flex h-12 items-center justify-between gap-2 px-3 sm:h-14 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <div className="md:hidden"><NexusLogo size={26} showWordmark={false} /></div>
              <h1 className="truncate text-sm font-bold sm:text-base">{currentTitle}</h1>
              {tvMode && <span className="rounded-md bg-blue-600/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-400">TV 遥控</span>}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button onClick={() => setCommandPaletteOpen(true)} className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-blue-500/40 sm:px-3.5" title="全局搜索 (/)"><Search className="h-3.5 w-3.5" /><span className="hidden sm:inline">搜频道 / 节目...</span><kbd className="hidden rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] lg:inline">/</kbd></button>
              <button onClick={() => void syncAllSourcesAndEpg()} disabled={syncingAll} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-600/25 disabled:opacity-50" title="一键更新全部直播源与电子节目单"><RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} /><span className="hidden sm:inline">{syncingAll ? '同步中...' : '更新源/EPG'}</span></button>
              <button onClick={toggleTvMode} className={`rounded-full p-2 ${tvMode ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`} title="TV 大屏遥控模式"><MonitorPlay className="h-4 w-4" /></button>
              <button onClick={() => setActiveTab('settings')} className={`rounded-full p-2 md:hidden ${activeTab === 'settings' ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`} title="系统设置"><Settings className="h-4 w-4" /></button>
              <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="rounded-full bg-[var(--bg-elevated)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]" title="切换深浅色">{theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}</button>
            </div>
          </div>
        </header>
        <main className="phone-landscape-main flex-1 overflow-x-hidden px-2.5 py-3 pb-20 sm:px-5 md:py-4 md:pb-6">{children}</main>
      </div>

      <nav style={isNativeAndroid ? undefined : { paddingBottom: 'env(safe-area-inset-bottom, 0px)' }} className="phone-landscape-hide fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface-glass)] backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-5 px-1 py-1">
          {MOBILE_NAV.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setActiveTab(id)} className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${activeTab === id ? 'bg-blue-600/15 text-blue-400' : 'text-[var(--text-muted)]'}`}><Icon className="h-4 w-4" /><span>{label}</span></button>
          ))}
        </div>
      </nav>
      <RemoteModal open={remoteOpen} onClose={() => setRemoteOpen(false)} />
    </div>
  );
};
