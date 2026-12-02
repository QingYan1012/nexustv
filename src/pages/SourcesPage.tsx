import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Globe,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Server,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { PublicIndexModal } from '../components/PublicIndexModal';
import { EPG_PRESETS, STREAMTV_SOURCE_PRESETS } from '../data/presets';
import { useAppStore } from '../store/useAppStore';

export const SourcesPage: React.FC = () => {
  const sources = useAppStore((s) => s.sources);
  const cleanerRules = useAppStore((s) => s.cleanerRules);
  const toggleSourceEnabled = useAppStore((s) => s.toggleSourceEnabled);
  const removeSource = useAppStore((s) => s.removeSource);
  const refreshSource = useAppStore((s) => s.refreshSource);
  const addM3uSource = useAppStore((s) => s.addM3uSource);
  const addXtreamSource = useAppStore((s) => s.addXtreamSource);
  const refreshEpgFromUrl = useAppStore((s) => s.refreshEpgFromUrl);
  const oneClickRefreshEpg = useAppStore((s) => s.oneClickRefreshEpg);
  const addCleanerRule = useAppStore((s) => s.addCleanerRule);
  const toggleCleanerRule = useAppStore((s) => s.toggleCleanerRule);
  const removeCleanerRule = useAppStore((s) => s.removeCleanerRule);
  const scriptServices = useAppStore((s) => s.scriptServices);
  const addScriptService = useAppStore((s) => s.addScriptService);
  const toggleScriptService = useAppStore((s) => s.toggleScriptService);
  const removeScriptService = useAppStore((s) => s.removeScriptService);
  const networkRegion = useAppStore((s) => s.networkRegion);
  const detectedRegion = useAppStore((s) => s.detectedRegion);
  const setNetworkRegion = useAppStore((s) => s.setNetworkRegion);
  const verifyOnImport = useAppStore((s) => s.verifyOnImport);
  const setVerifyOnImport = useAppStore((s) => s.setVerifyOnImport);
  const pruneOfflineOnImport = useAppStore((s) => s.pruneOfflineOnImport);
  const setPruneOfflineOnImport = useAppStore((s) => s.setPruneOfflineOnImport);
  const importVerifyStatus = useAppStore((s) => s.importVerifyStatus);
  const indexPagesText = useAppStore((s) => s.indexPagesText);
  const setIndexPagesText = useAppStore((s) => s.setIndexPagesText);
  const discoverProgress = useAppStore((s) => s.discoverProgress);
  const autoDiscoverOpenSources = useAppStore((s) => s.autoDiscoverOpenSources);
  const setSourceRefreshHours = useAppStore((s) => s.setSourceRefreshHours);

  const [svcName, setSvcName] = useState('');
  const [svcCmd, setSvcCmd] = useState('python');
  const [svcArgs, setSvcArgs] = useState('');
  const [svcPort, setSvcPort] = useState('35455');

  const [importTab, setImportTab] = useState<'m3u' | 'xtream' | 'epg'>('m3u');
  const [m3uName, setM3uName] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');
  const [m3uText, setM3uText] = useState('');
  const [xtreamName, setXtreamName] = useState('');
  const [xtreamHost, setXtreamHost] = useState('');
  const [xtreamUser, setXtreamUser] = useState('');
  const [xtreamPass, setXtreamPass] = useState('');
  const [epgUrl, setEpgUrl] = useState('');
  const [epgMsg, setEpgMsg] = useState<string | null>(null);
  const [indexOpen, setIndexOpen] = useState(false);

  const [rulePattern, setRulePattern] = useState('');
  const [ruleReplace, setRuleReplace] = useState('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await addM3uSource({ name: file.name.replace(/\.(m3u8?|txt)$/i, ''), rawContent: text });
    e.target.value = '';
  };

  const handleImportM3U = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!m3uUrl.trim() && !m3uText.trim()) return;
    await addM3uSource({
      name: m3uName || '新 M3U 订阅',
      url: m3uUrl.trim() || undefined,
      rawContent: m3uText.trim() || undefined,
    });
    setM3uName('');
    setM3uUrl('');
    setM3uText('');
  };

  const handleImportXtream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!xtreamHost.trim() || !xtreamUser.trim()) return;
    await addXtreamSource({
      name: xtreamName || 'Xtream 订阅',
      host: xtreamHost.trim(),
      username: xtreamUser.trim(),
      password: xtreamPass,
    });
    setXtreamName('');
    setXtreamHost('');
    setXtreamUser('');
    setXtreamPass('');
  };

  const handleImportEpg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!epgUrl.trim()) return;
    setEpgMsg('正在拉取并解析 XMLTV...');
    try {
      const count = await refreshEpgFromUrl(epgUrl.trim());
      setEpgMsg(`成功导入 ${count} 条节目单记录`);
    } catch (err) {
      setEpgMsg(err instanceof Error ? err.message : 'XMLTV 拉取失败');
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 p-4 md:p-6">
      {/* Add Source Center (APTV + IPTVnator) */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">配置中心 · 添加订阅源与节目单</h2>
            <p className="text-xs text-[var(--text-muted)]">
              支持 M3U/M3U8（含 GitHub 多镜像自动回退）、Xtream Codes API 与 XMLTV 节目单
            </p>
          </div>
          <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-xs">
            <button
              onClick={() => setImportTab('m3u')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                importTab === 'm3u' ? 'bg-blue-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              M3U / 本地文件
            </button>
            <button
              onClick={() => setImportTab('xtream')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                importTab === 'xtream' ? 'bg-blue-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              Xtream Codes
            </button>
            <button
              onClick={() => setImportTab('epg')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                importTab === 'epg' ? 'bg-blue-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              XMLTV 节目单
            </button>
          </div>
        </div>

        {importTab === 'm3u' && (
          <form onSubmit={handleImportM3U} className="space-y-3">
            {/* Network Environment & Import Verification Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--text-secondary)]">网络环境：</span>
                {(
                  [
                    { id: 'auto', label: `自动 (${detectedRegion === 'cn' ? '国内' : '海外'})` },
                    { id: 'cn', label: '国内网络 (jsDelivr 优先)' },
                    { id: 'overseas', label: '海外网络 (GitHub 直连)' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNetworkRegion(item.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      networkRegion === item.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px]">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={verifyOnImport}
                    onChange={(e) => setVerifyOnImport(e.target.checked)}
                    className="accent-blue-500"
                  />
                  <span>抓取时核实可用性</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pruneOfflineOnImport}
                    onChange={(e) => setPruneOfflineOnImport(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>自动剔除失效/不兼容线路</span>
                </label>
              </div>
            </div>

            {importVerifyStatus && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs font-medium text-cyan-300">
                {importVerifyStatus}
              </div>
            )}

            {/* StreamTV-Sources One-Click Presets */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
              <div className="mb-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                streamtv-sources 仓库一键订阅（自动集成 XMLTV 节目单）：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STREAMTV_SOURCE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      addM3uSource({
                        name: preset.label,
                        url: preset.url,
                        epgUrl: preset.epgUrl,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium hover:border-blue-500/50 hover:text-blue-400"
                  >
                    <span className="rounded bg-blue-500/15 px-1 py-0.5 text-[9px] font-bold text-blue-400">
                      {preset.tag}
                    </span>
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <input
                value={m3uName}
                onChange={(e) => setM3uName(e.target.value)}
                placeholder="源名称（如：国内聚合源）"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
              <input
                value={m3uUrl}
                onChange={(e) => setM3uUrl(e.target.value)}
                placeholder="M3U/M3U8 订阅链接 (支持 GitHub Raw 自动镜像)"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs md:col-span-2 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <textarea
              value={m3uText}
              onChange={(e) => setM3uText(e.target.value)}
              rows={2}
              placeholder="或者直接粘贴 #EXTM3U 文本内容..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Plus className="h-3.5 w-3.5" /> 导入 M3U 源
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-hover)]">
                <Upload className="h-3.5 w-3.5" /> 上传本地 .m3u / .m3u8
                <input type="file" accept=".m3u,.m3u8,.txt" onChange={handleFileUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setIndexOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
              >
                <Globe className="h-3.5 w-3.5" /> 按台名搜公开索引
              </button>
            </div>
          </form>
        )}

        {importTab === 'xtream' && (
          <form onSubmit={handleImportXtream} className="grid gap-3 md:grid-cols-4">
            <input
              value={xtreamName}
              onChange={(e) => setXtreamName(e.target.value)}
              placeholder="账号别名"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={xtreamHost}
              onChange={(e) => setXtreamHost(e.target.value)}
              placeholder="服务器地址 http://host:port"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={xtreamUser}
              onChange={(e) => setXtreamUser(e.target.value)}
              placeholder="用户名"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="password"
                value={xtreamPass}
                onChange={(e) => setXtreamPass(e.target.value)}
                placeholder="密码"
                className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                连接
              </button>
            </div>
          </form>
        )}

        {importTab === 'epg' && (
          <form onSubmit={handleImportEpg} className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {EPG_PRESETS.map((epg) => (
                <button
                  key={epg.url}
                  type="button"
                  onClick={() => setEpgUrl(epg.url)}
                  className={`rounded-xl px-2.5 py-1 text-[11px] font-medium transition ${
                    epgUrl === epg.url
                      ? 'bg-cyan-600 text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {epg.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={epgUrl}
                onChange={(e) => setEpgUrl(e.target.value)}
                placeholder="输入 XMLTV 地址 (如 https://epg.51zmt.top:8000/e.xml)"
                className="min-w-[260px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
              >
                <Globe className="h-3.5 w-3.5" /> 拉取指定 XMLTV
              </button>
              <button
                type="button"
                onClick={async () => {
                  setEpgMsg('正在一键拉取内置/订阅源节目单...');
                  try {
                    const count = await oneClickRefreshEpg();
                    setEpgMsg(`一键拉取成功：已更新 ${count} 条节目单`);
                  } catch (err) {
                    setEpgMsg(err instanceof Error ? err.message : '拉取失败');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <RefreshCw className="h-3.5 w-3.5" /> 一键拉取节目单
              </button>
              {epgMsg && <span className="w-full text-xs text-[var(--text-secondary)]">{epgMsg}</span>}
            </div>
          </form>
        )}
      </section>

      {/* Auto-Discovery Crawler (index_pages.txt -> HTML extract -> 2-hop HLS check) */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Globe className="h-4 w-4 text-emerald-400" />
              全网自动历寻开放订阅与索引页（<code>index_pages.txt</code>）
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              自动遍历下方列表，遇到网页（如 51zmt / LQTV）自动抓取其中的 .m3u / .m3u8 / .txt 链接，经过去重与 2-hop HLS 媒体段核实后自动入库。
            </p>
          </div>
          <button
            type="button"
            disabled={discoverProgress?.running}
            onClick={() => void autoDiscoverOpenSources()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${discoverProgress?.running ? 'animate-spin' : ''}`} />
            {discoverProgress?.running ? '正在历寻核实...' : '一键自动历寻并入库'}
          </button>
        </div>

        <textarea
          rows={5}
          value={indexPagesText}
          onChange={(e) => setIndexPagesText(e.target.value)}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)] focus:border-blue-500 focus:outline-none"
        />

        {discoverProgress && (
          <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300">
            {discoverProgress.stage}
          </div>
        )}
      </section>

      {/* Active Sources List (StreamTV isolation + APTV cards) */}
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Database className="h-4 w-4 text-blue-400" /> 已登记订阅源 ({sources.length})
        </h3>
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          {sources.map((src) => (
            <div
              key={src.id}
              className={`min-w-0 overflow-hidden rounded-2xl border p-4 transition ${
                src.enabled
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 opacity-60'
              }`}
            >
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold">{src.name}</span>
                    <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                      {src.type === 'xtream' ? 'Xtream' : 'M3U'}
                    </span>
                    {src.status === 'ready' && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-[var(--text-muted)]">
                    {src.url || '本地导入文件'}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span>{src.channelCount} 个频道</span>
                    <label className="inline-flex items-center gap-1">
                      <span>静默刷新:</span>
                      <select
                        value={src.autoRefreshHours}
                        onChange={(e) => setSourceRefreshHours(src.id, Number(e.target.value))}
                        className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--text-primary)] focus:outline-none"
                      >
                        <option value={4}>每 4h</option>
                        <option value={6}>每 6h</option>
                        <option value={12}>每 12h</option>
                        <option value={24}>每 24h</option>
                      </select>
                    </label>
                    {src.errorMessage && (
                      <span className="text-red-400">{src.errorMessage}</span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => toggleSourceEnabled(src.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      src.enabled
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                    }`}
                  >
                    {src.enabled ? '已启用' : '已隔离'}
                  </button>
                  {src.url && (
                    <button
                      onClick={() => refreshSource(src.id)}
                      title="立即刷新"
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${src.status === 'syncing' ? 'animate-spin text-blue-400' : ''}`}
                      />
                    </button>
                  )}
                  <button
                    onClick={() => removeSource(src.id)}
                    title="移除源"
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TiviMate Channel Name Cleaner Rules */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <div className="mb-3 flex items-center gap-2">
          <Scissors className="h-4 w-4 text-cyan-400" />
          <h3 className="text-sm font-bold">台名清洗规则（TiviMate Channel Names Editor）</h3>
        </div>
        <p className="mb-4 text-xs text-[var(--text-muted)]">
          自动剔除源里杂乱的前后缀（如 <code>US | </code>、<code>[FHD]</code>），仅作用于界面展示，不破坏原始订阅。
        </p>

        <div className="mb-4 flex flex-wrap gap-2">
          <input
            value={rulePattern}
            onChange={(e) => setRulePattern(e.target.value)}
            placeholder="匹配正则或文本（如 ^HK\s*\|\s*）"
            className="min-w-[200px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />
          <input
            value={ruleReplace}
            onChange={(e) => setRuleReplace(e.target.value)}
            placeholder="替换为（留空即删除）"
            className="w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />
          <button
            onClick={() => {
              if (!rulePattern.trim()) return;
              addCleanerRule({
                pattern: rulePattern.trim(),
                replacement: ruleReplace,
                isRegex: true,
                enabled: true,
              });
              setRulePattern('');
              setRuleReplace('');
            }}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            添加规则
          </button>
        </div>

        <div className="space-y-2">
          {cleanerRules.map((rule) => (
            <div
              key={rule.id}
              className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs"
            >
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={() => toggleCleanerRule(rule.id)}
                  className="accent-blue-500"
                />
                <code className="rounded bg-black/25 px-2 py-0.5 text-cyan-400">{rule.pattern}</code>
                <span className="text-[var(--text-muted)]">→</span>
                <span className="text-[var(--text-secondary)]">
                  {rule.replacement ? `"${rule.replacement}"` : '（删除）'}
                </span>
              </div>
              <button
                onClick={() => removeCleanerRule(rule.id)}
                className="text-[var(--text-muted)] hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* StreamTV Local Script Services Manager */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <div className="mb-3 flex items-center gap-2">
          <Server className="h-4 w-4 text-blue-400" />
          <h3 className="text-sm font-bold">本机脚本服务管理（StreamTV ServiceManager）</h3>
        </div>
        <p className="mb-4 text-xs text-[var(--text-muted)]">
          登记并启停本机代理/聚合脚本（Tauri 桌面端自动管理子进程），支持一键订阅服务暴露的本地 M3U 接口。
        </p>

        <div className="mb-4 grid gap-2 md:grid-cols-5">
          <input
            value={svcName}
            onChange={(e) => setSvcName(e.target.value)}
            placeholder="服务名称"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />
          <input
            value={svcCmd}
            onChange={(e) => setSvcCmd(e.target.value)}
            placeholder="命令 (python / node)"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />
          <input
            value={svcArgs}
            onChange={(e) => setSvcArgs(e.target.value)}
            placeholder="参数 (如 server.py)"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs md:col-span-2 focus:border-blue-500 focus:outline-none"
          />
          <div className="flex gap-2">
            <input
              value={svcPort}
              onChange={(e) => setSvcPort(e.target.value)}
              placeholder="端口"
              className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
            />
            <button
              onClick={() => {
                if (!svcName.trim() || !svcCmd.trim()) return;
                addScriptService({
                  name: svcName.trim(),
                  command: svcCmd.trim(),
                  args: svcArgs.trim(),
                  port: Number(svcPort) || 35455,
                  lanEnabled: false,
                  playlistEndpoint: '/live.m3u',
                });
                setSvcName('');
                setSvcArgs('');
              }}
              className="flex-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              登记
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {scriptServices.map((svc) => {
            const localUrl = `http://127.0.0.1:${svc.port}${svc.playlistEndpoint}`;
            return (
              <div
                key={svc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        svc.running ? 'animate-pulse bg-emerald-400' : 'bg-slate-500'
                      }`}
                    />
                    <span className="font-semibold">{svc.name}</span>
                    <code className="rounded bg-black/25 px-1.5 py-0.5 text-[11px] text-cyan-400">
                      {svc.command} {svc.args}
                    </code>
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                    订阅地址: {localUrl}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleScriptService(svc.id)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold ${
                      svc.running
                        ? 'bg-amber-500/20 text-amber-400'
                        : 'bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    {svc.running ? (
                      <>
                        <Square className="h-3 w-3 fill-current" /> 停止
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 fill-current" /> 启动
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => addM3uSource({ name: svc.name, url: localUrl })}
                    className="rounded-xl bg-blue-600/20 px-3 py-1.5 font-medium text-blue-400 hover:bg-blue-600/30"
                  >
                    一键订阅
                  </button>
                  <button
                    onClick={() => removeScriptService(svc.id)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <PublicIndexModal open={indexOpen} onClose={() => setIndexOpen(false)} />
    </div>
  );
};
