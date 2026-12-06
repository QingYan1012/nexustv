import React, { useRef, useState } from 'react';
import { Download, Globe, Lock, RotateCcw, Shield, Sliders, Upload } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store/useAppStore';
import { UI } from '../types/iptv';

export const SettingsPage: React.FC = () => {
  const { playerSettings, updatePlayerSettings, globalHeaders, updateGlobalHeaders, pinHash, setPinLock, clearPinLock, lockApp, exportBackupJson, importBackupJson, resetDemoData } =
    useAppStore(
      useShallow((s) => ({
        playerSettings: s.playerSettings, updatePlayerSettings: s.updatePlayerSettings,
        globalHeaders: s.globalHeaders, updateGlobalHeaders: s.updateGlobalHeaders,
        pinHash: s.pinHash, setPinLock: s.setPinLock, clearPinLock: s.clearPinLock, lockApp: s.lockApp,
        exportBackupJson: s.exportBackupJson, importBackupJson: s.importBackupJson, resetDemoData: s.resetDemoData,
      })),
    );

  const [uaDraft, setUaDraft] = useState<string | null>(null);
  const [headersDraft, setHeadersDraft] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  const uaInput = uaDraft ?? globalHeaders.userAgent;
  const headersInput = headersDraft ?? globalHeaders.customHeaders;

  const sliders = [
    { label: 'OSD 自动隐藏时间', text: `${playerSettings.osdTimeoutSec} 秒`, min: 2, max: 15, step: 1, val: playerSettings.osdTimeoutSec, set: (v: number) => updatePlayerSettings({ osdTimeoutSec: v }) },
    { label: 'OSD 面板不透明度', text: `${Math.round(playerSettings.osdOpacity * 100)}%`, min: 0.45, max: 0.95, step: 0.05, val: playerSettings.osdOpacity, set: (v: number) => updatePlayerSettings({ osdOpacity: v }) },
    { label: '单路重试等待时间（超时切备用源）', text: `${playerSettings.retryDelaySec} 秒`, min: 3, max: 12, step: 1, val: playerSettings.retryDelaySec, set: (v: number) => updatePlayerSettings({ retryDelaySec: v }) },
    { label: '每条线路最大重试次数', text: `${playerSettings.maxRetriesPerRoute} 次`, min: 1, max: 6, step: 1, val: playerSettings.maxRetriesPerRoute, set: (v: number) => updatePlayerSettings({ maxRetriesPerRoute: v }) },
  ];

  const toggles = [
    ['显示频道台号', playerSettings.showChannelNumbers, (v: boolean) => updatePlayerSettings({ showChannelNumbers: v })],
    ['直播列表右侧实时画面预览', playerSettings.enableLiveCardPreview, (v: boolean) => updatePlayerSettings({ enableLiveCardPreview: v })],
    ['电子节目单顶部小窗预览', playerSettings.showGuidePreview, (v: boolean) => updatePlayerSettings({ showGuidePreview: v })],
  ] as const;

  const handleExport = () => {
    const blob = new Blob([exportBackupJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nexustv-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg('备份文件已导出');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {msg && <div className="rounded-2xl bg-blue-600/15 px-4 py-2.5 text-xs text-blue-400">{msg}</div>}

      <div className="glass-panel space-y-4 rounded-3xl p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Sliders className="h-4 w-4 text-blue-400" /> 播放器与 OSD 交互策略</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {sliders.map((sl) => (
            <label key={sl.label} className="space-y-1 text-xs">
              <div className="flex justify-between"><span>{sl.label}</span><span className="text-blue-400 tabular-nums">{sl.text}</span></div>
              <input type="range" min={sl.min} max={sl.max} step={sl.step} value={sl.val} onChange={(e) => sl.set(Number(e.target.value))} className="w-full accent-blue-500" />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-5 pt-1 text-xs">
          {toggles.map(([label, checked, onChange]) => (
            <label key={label} className="inline-flex items-center gap-2">
              <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-blue-600" /> {label}
            </label>
          ))}
        </div>
      </div>

      <div className="glass-panel space-y-3 rounded-3xl p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Globe className="h-4 w-4 text-cyan-400" /> 全局请求头 (User-Agent / 防盗链)</h2>
        <input value={uaInput} onChange={(e) => setUaDraft(e.target.value)} placeholder="默认 User-Agent (如 OkHttp/4.12.0 或 APTV/1.0)" className={UI.input} />
        <textarea value={headersInput} onChange={(e) => setHeadersDraft(e.target.value)} rows={2} placeholder="附加请求头（每行 Key: Value）" className={UI.input} />
        <button onClick={() => { updateGlobalHeaders({ userAgent: uaInput.trim(), customHeaders: headersInput.trim() }); setUaDraft(null); setHeadersDraft(null); setMsg('全局请求头已保存'); }} className={UI.btnPrimary}>保存请求头配置</button>
      </div>

      <div className="glass-panel space-y-3 rounded-3xl p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Shield className="h-4 w-4 text-amber-400" /> 应用安全锁 (128-bit 盐 + SHA-256 + 防爆破冷却)</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input type="password" maxLength={8} value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="设置 4-8 位 PIN 码" className={`${UI.input} max-w-[200px]`} />
          <button onClick={async () => { if (pinInput.length < 4) { setMsg('PIN 码至少 4 位'); return; } await setPinLock(pinInput); setPinInput(''); setMsg('PIN 安全锁已启用'); }} className={UI.btnPrimary}>{pinHash ? '更新 PIN' : '启用 PIN 锁'}</button>
          {pinHash && (
            <>
              <button onClick={lockApp} className="inline-flex items-center gap-1 rounded-2xl bg-amber-500/20 px-3.5 py-2 text-xs text-amber-400"><Lock className="h-3.5 w-3.5" /> 立即锁定</button>
              <button onClick={() => { clearPinLock(); setMsg('已移除 PIN 锁'); }} className="rounded-2xl bg-red-500/15 px-3.5 py-2 text-xs text-red-400">清除密码</button>
            </>
          )}
        </div>
      </div>

      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExport} className={UI.btnPrimary}><Download className="h-3.5 w-3.5" /> 导出配置备份 (.json)</button>
          <button onClick={() => backupFileRef.current?.click()} className={UI.btnGhost}><Upload className="h-3.5 w-3.5" /> 导入恢复备份</button>
          <input ref={backupFileRef} type="file" accept=".json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { importBackupJson(await f.text()); setUaDraft(null); setHeadersDraft(null); setMsg('配置备份已恢复'); } catch { setMsg('备份 JSON 格式无效'); } e.target.value = ''; }} className="hidden" />
        </div>
        <button onClick={() => { resetDemoData(); setUaDraft(null); setHeadersDraft(null); setMsg('已清空本地缓存并恢复出厂演示数据'); }} className="inline-flex items-center gap-1.5 rounded-2xl bg-red-500/15 px-4 py-2 text-xs font-medium text-red-400 hover:bg-red-500/25">
          <RotateCcw className="h-3.5 w-3.5" /> 恢复默认演示数据
        </button>
      </div>
    </div>
  );
};
