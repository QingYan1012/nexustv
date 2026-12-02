import React from 'react';
import {
  Calendar,
  Database,
  Film,
  Home,
  MonitorPlay,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Settings,
  Sun,
  Tv,
  Tv2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { NavTab } from '../types/iptv';
import { NexusLogo } from './NexusLogo';

interface NavItem {
  id: NavTab;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: '首页', subtitle: '继续观看与精选推荐', icon: Home },
  { id: 'live', label: '直播频道', subtitle: '实时预览与多路合并', icon: Tv },
  { id: 'guide', label: '电视指南', subtitle: 'TiviMate 横向时间轴', icon: Calendar },
  { id: 'vod', label: '点播剧集', subtitle: '海报墙与多尺寸视图', icon: Film },
  { id: 'official', label: '官方直播', subtitle: '央视频官网直连解码', icon: Radio },
  { id: 'sources', label: '订阅与服务', subtitle: 'M3U / Xtream / 本地脚本', icon: Database },
  { id: 'settings', label: '系统设置', subtitle: '外观、OSD、PIN锁与备份', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const sidebarCompact = useAppStore((s) => s.sidebarCompact);
  const toggleSidebarCompact = useAppStore((s) => s.toggleSidebarCompact);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const tvMode = useAppStore((s) => s.tvMode);
  const toggleTvMode = useAppStore((s) => s.toggleTvMode);
  const activeRoute = useAppStore((s) => s.activeRoute);
  const setFullscreenPlayer = useAppStore((s) => s.setFullscreenPlayer);

  const currentMeta = NAV_ITEMS.find((i) => i.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Collapsible Sidebar (IPTVnator + WinUI/macOS hybrid) */}
      <aside
        className={`hidden md:flex flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-200 ${
          sidebarCompact ? 'w-[72px]' : 'w-[228px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-4">
          <NexusLogo size={34} showWordmark={!sidebarCompact} compact={sidebarCompact} />
          {!sidebarCompact && (
            <button
              onClick={toggleSidebarCompact}
              title="收起侧栏"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {sidebarCompact && (
          <div className="mb-2 flex justify-center">
            <button
              onClick={toggleSidebarCompact}
              title="展开侧栏"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 space-y-1 px-2.5 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                title={sidebarCompact ? item.label : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-blue-500/15 text-blue-400 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.25)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                } ${sidebarCompact ? 'justify-center px-0' : ''}`}
              >
                <Icon className={`h-4.5 w-4.5 shrink-0 ${active ? 'text-blue-400' : ''}`} />
                {!sidebarCompact && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom quick indicators */}
        <div className="border-t border-[var(--border-subtle)] p-3">
          {activeRoute && (
            <button
              onClick={() => setFullscreenPlayer(true)}
              className={`mb-2 flex w-full items-center gap-2.5 rounded-xl bg-blue-500/10 p-2 text-left text-xs text-blue-400 hover:bg-blue-500/20 ${
                sidebarCompact ? 'justify-center' : ''
              }`}
            >
              <MonitorPlay className="h-4 w-4 shrink-0 animate-pulse" />
              {!sidebarCompact && (
                <div className="min-w-0">
                  <div className="truncate font-semibold">{activeRoute.name}</div>
                  <div className="text-[10px] text-blue-300/80">点击回到全屏播放</div>
                </div>
              )}
            </button>
          )}
          {!sidebarCompact && (
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>NexusTV v0.2.0</span>
              <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5">Phase 1-2</span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Unified Header */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-3">
            <div className="md:hidden">
              <NexusLogo size={28} showWordmark={false} />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                {currentMeta.label}
              </h1>
              <p className="hidden text-xs text-[var(--text-muted)] sm:block">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Command Palette Trigger (IPTVnator Ctrl+K) */}
            <button
              onClick={() => setCommandPaletteOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">搜索频道 / 节目 / 指令...</span>
              <kbd className="hidden rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] lg:inline">
                Ctrl K
              </kbd>
            </button>

            {/* TV 10-foot Focus Mode (Desktop/TV bar) */}
            <button
              onClick={toggleTvMode}
              title="切换 TV 遥控器 10-foot 焦点模式"
              className={`hidden md:flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                tvMode
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-400'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Tv2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">TV 模式</span>
            </button>

            {/* Mobile quick access to VOD & Settings */}
            <button
              onClick={() => setActiveTab('vod')}
              title="点播剧集"
              className={`rounded-xl border p-2 md:hidden ${
                activeTab === 'vod'
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-400'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              <Film className="h-4 w-4" />
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              title="系统设置"
              className={`rounded-xl border p-2 md:hidden ${
                activeTab === 'settings'
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-400'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              <Settings className="h-4 w-4" />
            </button>

            {/* Theme Switcher */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title="切换深/浅色外观"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-blue-500" />}
            </button>
          </div>
        </header>

        {/* Scrollable Canvas */}
        <main className="flex-1 overflow-y-auto pb-20 md:pb-6">{children}</main>
      </div>

      {/* Mobile Bottom Navigation: APTV + TiviMate unified pill style */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 flex h-16 items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-1.5 backdrop-blur-xl md:hidden">
        {[
          { id: 'home', label: '首页' },
          { id: 'live', label: '直播' },
          { id: 'guide', label: '指南' },
          { id: 'official', label: '央视频' },
          { id: 'sources', label: '订阅' },
        ].map((tab) => {
          const item = NAV_ITEMS.find((i) => i.id === tab.id)!;
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                active
                  ? 'bg-blue-500/15 text-blue-400'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
