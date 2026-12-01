import React, { useState } from 'react';
import { Check, Download, Globe, Lock, Monitor, Moon, RotateCcw, Sliders, Sun, Tv2, Upload, Zap } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const SettingsPage: React.FC = () => {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const tvMode = useAppStore((s) => s.tvMode);
  const toggleTvMode = useAppStore((s) => s.toggleTvMode);
  const playerSettings = useAppStore((s) => s.playerSettings);
  const updatePlayerSettings = useAppStore((s) => s.updatePlayerSettings);
  const globalHeaders = useAppStore((s) => s.globalHeaders);
  const updateGlobalHeaders = useAppStore((s) => s.updateGlobalHeaders);
  const pinHash = useAppStore((s) => s.pinHash);
  const setPinLock = useAppStore((s) => s.setPinLock);
  const clearPinLock = useAppStore((s) => s.clearPinLock);
  const lockApp = useAppStore((s) => s.lockApp);
  const exportBackupJson = useAppStore((s) => s.exportBackupJson);
  const importBackupJson = useAppStore((s) => s.importBackupJson);
  const resetDemoData = useAppStore((s) => s.resetDemoData);

  const [newPin, setNewPin] = useState('');
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [uaInput, setUaInput] = useState(globalHeaders.userAgent);
  const [customHeadersInput, setCustomHeadersInput] = useState(globalHeaders.customHeaders);
  const [headerSaved, setHeaderSaved] = useState(false);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      {/* Appearance */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <h2 className="mb-4 text-base font-bold">外观与多端适配</h2>
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              { id: 'dark', label: '影院深色', icon: Moon },
              { id: 'light', label: '净白浅色', icon: Sun },
              { id: 'system', label: '跟随系统', icon: Monitor },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = theme === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTheme(item.id)}
                className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-semibold transition ${
                  active
                    ? 'border-blue-500 bg-blue-500/15 text-blue-400'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="h-4 w-4" /> {item.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
          <div className="flex items-center gap-3">
            <Tv2 className="h-5 w-5 text-blue-400" />
            <div>
              <div className="text-sm font-semibold">TV 10-foot 遥控器焦点模式</div>
              <div className="text-xs text-[var(--text-muted)]">
                开启高亮焦点环与微缩放反馈，适配客厅遥控器 / 键盘方向键漫游
              </div>
            </div>
          </div>
          <button
            onClick={toggleTvMode}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
              tvMode ? 'bg-blue-600 text-white' : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
            }`}
          >
            {tvMode ? '已开启' : '未开启'}
          </button>
        </div>
      </section>

      {/* TiviMate OSD & TV Guide Controls */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Sliders className="h-4 w-4 text-cyan-400" />
          <h2 className="text-base font-bold">播放器 OSD 与指南设置（TiviMate 风格）</h2>
        </div>

        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">控制栏自动隐藏超时</div>
              <div className="text-[var(--text-muted)]">无操作后自动收起悬浮控制岛的时间</div>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={2}
                max={15}
                value={playerSettings.osdTimeoutSec}
                onChange={(e) =>
                  updatePlayerSettings({ osdTimeoutSec: Number(e.target.value) })
                }
                className="accent-blue-500"
              />
              <span className="w-10 text-right font-semibold tabular-nums">
                {playerSettings.osdTimeoutSec}s
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">OSD 面板透明度</div>
              <div className="text-[var(--text-muted)]">调节播放页浮层与左侧频道抽屉的背景不透明度</div>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={45}
                max={95}
                value={Math.round(playerSettings.osdOpacity * 100)}
                onChange={(e) =>
                  updatePlayerSettings({ osdOpacity: Number(e.target.value) / 100 })
                }
                className="accent-blue-500"
              />
              <span className="w-10 text-right font-semibold tabular-nums">
                {Math.round(playerSettings.osdOpacity * 100)}%
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">换源重试等待时间（重试 3 次后自动切换）</div>
              <div className="text-[var(--text-muted)]">当前线路卡顿或报错时，等待 3–10 秒并重试 3 次后再切备用源</div>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={3}
                max={10}
                value={playerSettings.retryDelaySec}
                onChange={(e) =>
                  updatePlayerSettings({ retryDelaySec: Number(e.target.value) })
                }
                className="accent-blue-500"
              />
              <span className="w-10 text-right font-semibold tabular-nums">
                {playerSettings.retryDelaySec}s
              </span>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[var(--bg-elevated)] px-4 py-3">
            <div>
              <div className="text-sm font-medium">在频道列表中显示频道号</div>
              <div className="text-[var(--text-muted)]">参考 TiviMate：部分源频道号混乱时可关闭</div>
            </div>
            <input
              type="checkbox"
              checked={playerSettings.showChannelNumbers}
              onChange={(e) =>
                updatePlayerSettings({ showChannelNumbers: e.target.checked })
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">换源重试等待时间（重试 3 次后自动切换）</div>
              <div className="text-[var(--text-muted)]">当前线路卡顿或报错时，等待 3–10 秒并重试 3 次后再切备用源</div>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={3}
                max={10}
                value={playerSettings.retryDelaySec}
                onChange={(e) =>
                  updatePlayerSettings({ retryDelaySec: Number(e.target.value) })
                }
                className="accent-blue-500"
              />
              <span className="w-10 text-right font-semibold tabular-nums">
                {playerSettings.retryDelaySec}s
              </span>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[var(--bg-elevated)] px-4 py-3">
            <div>
              <div className="text-sm font-medium">电视指南顶部显示实时预览小窗</div>
              <div className="text-[var(--text-muted)]">浏览 EPG 时间轴时保持当前频道画中画播放</div>
            </div>
            <input
              type="checkbox"
              checked={playerSettings.showGuidePreview}
              onChange={(e) =>
                updatePlayerSettings({ showGuidePreview: e.target.checked })
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>
        </div>
      </section>

      {/* Global HTTP Headers (StreamTV) */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <div className="mb-1 flex items-center gap-2">
          <Globe className="h-4 w-4 text-rose-400" />
          <h2 className="text-base font-bold">全局请求头（StreamTV）</h2>
        </div>
        <p className="mb-4 text-xs text-[var(--text-muted)]">
          拉列表、抓节目单、实时预览和播放都会带上；源级与频道级的同名请求头优先级更高。
        </p>

        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              User-Agent
            </label>
            <input
              value={uaInput}
              onChange={(e) => setUaInput(e.target.value)}
              placeholder="例如 qqlive / AptvPlayer / okhttp/4.12.0"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs focus:border-blue-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              不少转播流只认特定 UA，没有 UA 会一直返回 403
            </p>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              其余请求头
            </label>
            <textarea
              rows={2}
              value={customHeadersInput}
              onChange={(e) => setCustomHeadersInput(e.target.value)}
              placeholder="每行一条「名称: 值」，也接受「名称=值」"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUaInput('qqlive')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3.5 py-2 font-semibold text-rose-300 hover:bg-rose-500/30"
            >
              <Zap className="h-3.5 w-3.5" /> 填入常见 UA
            </button>
            <button
              type="button"
              onClick={() => {
                updateGlobalHeaders({
                  userAgent: uaInput.trim(),
                  customHeaders: customHeadersInput.trim(),
                });
                setHeaderSaved(true);
                window.setTimeout(() => setHeaderSaved(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-500"
            >
              <Check className="h-3.5 w-3.5" /> {headerSaved ? '已保存' : '保存'}
            </button>
          </div>

          {(globalHeaders.userAgent || globalHeaders.customHeaders) && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-[11px]">
              <div className="font-semibold text-[var(--text-primary)]">生效中的请求头</div>
              {globalHeaders.userAgent && (
                <div className="mt-1 text-[var(--text-secondary)]">
                  User-Agent: {globalHeaders.userAgent}
                </div>
              )}
              {globalHeaders.customHeaders && (
                <pre className="mt-1 whitespace-pre-wrap text-[var(--text-muted)]">
                  {globalHeaders.customHeaders}
                </pre>
              )}
            </div>
          )}
        </div>
      </section>

      {/* PIN App Lock & Config Backup (StreamTV) */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Lock className="h-4 w-4 text-blue-400" />
          <h2 className="text-base font-bold">安全锁与配置备份</h2>
        </div>

        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--bg-elevated)] p-4">
            <div>
              <div className="text-sm font-medium">应用 PIN 锁（SHA-256 加盐）</div>
              <div className="text-[var(--text-muted)]">
                {pinHash ? '已启用 PIN 保护，启动或手动锁定时需要验证' : '未设置 PIN 锁'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!pinHash ? (
                <>
                  <input
                    type="password"
                    maxLength={8}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="4-8位 PIN"
                    className="w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    onClick={async () => {
                      if (newPin.trim().length < 4) return;
                      await setPinLock(newPin.trim());
                      setNewPin('');
                    }}
                    className="rounded-xl bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-500"
                  >
                    启用
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={lockApp}
                    className="rounded-xl bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-500"
                  >
                    立即锁定
                  </button>
                  <button
                    onClick={clearPinLock}
                    className="rounded-xl bg-red-500/15 px-3 py-1.5 font-semibold text-red-400 hover:bg-red-500/25"
                  >
                    清除 PIN
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--bg-elevated)] p-4">
            <div>
              <div className="text-sm font-medium">配置导入 / 导出备份</div>
              <div className="text-[var(--text-muted)]">
                导出订阅源、收藏、分组隐藏、清洗规则与 OSD 偏好为 JSON 文件
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const blob = new Blob([exportBackupJson()], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `nexustv-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  setBackupMsg('已导出配置备份 JSON');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600/20 px-3 py-1.5 font-semibold text-blue-400 hover:bg-blue-600/30"
              >
                <Download className="h-3.5 w-3.5" /> 导出 JSON
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-medium hover:bg-[var(--bg-hover)]">
                <Upload className="h-3.5 w-3.5" /> 导入还原
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      importBackupJson(await file.text());
                      setBackupMsg('配置已成功还原');
                    } catch {
                      setBackupMsg('配置文件格式无效');
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
          {backupMsg && <p className="text-right text-xs text-emerald-400">{backupMsg}</p>}
        </div>
      </section>

      {/* Reset */}
      <section className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="text-xs">
          <div className="font-semibold">重置演示数据与本地缓存</div>
          <div className="text-[var(--text-muted)]">恢复初始演示源、EPG 节目单与默认设置</div>
        </div>
        <button
          onClick={resetDemoData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/20"
        >
          <RotateCcw className="h-3.5 w-3.5" /> 恢复默认
        </button>
      </section>
    </div>
  );
};
