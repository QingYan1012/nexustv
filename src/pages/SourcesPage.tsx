import React, { useEffect, useRef, useState } from 'react';
import { Check, Database, Globe, Play, Plus, QrCode, RefreshCw, Scissors, Terminal, Trash2, Upload } from 'lucide-react';
import { PublicIndexModal, RemoteModal } from '../components/Overlays';
import { EPG_PRESETS, mergeRepoStatusIntoPresets, STREAMTV_EPG_UPSTREAM_URL, STREAMTV_SOURCE_PRESETS, STREAMTV_STATUS_URL, type EpgPreset, type StreamTvPreset } from '../data/presets';
import { useAppStore } from '../store/useAppStore';
import { UI, type SourceTier } from '../types/iptv';
import { fetchTextWithMirrors } from '../utils/m3uParser';
import { isMobileRuntime } from '../utils/tauriBridge';

const TIER_LABELS: Record<SourceTier, string> = { 1: '🏆 Tier1 内网置顶', 2: '⚡ Tier2 主力源', 3: '🛡️ Tier3 应急兜底' };

export const SourcesPage: React.FC = () => {
  const {
    sources, cleanerRules, scriptServices, networkRegion, detectedRegion, verifyOnImport, pruneOfflineOnImport,
    importVerifyStatus, indexPagesText, discoverProgress, playerSettings, setNetworkRegion, setVerifyOnImport, setPruneOfflineOnImport,
    setIndexPagesText, autoDiscoverOpenSources, addM3uSource, addXtreamSource, refreshSource, toggleSourceEnabled,
    removeSource, setSourceRefreshHours, setSourceTier, refreshEpgFromUrl, oneClickRefreshEpg, addCleanerRule, toggleCleanerRule, removeCleanerRule,
    addScriptService, toggleScriptService, removeScriptService, updatePlayerSettings,
  } = useAppStore();

  const [tab, setTab] = useState<'m3u' | 'xtream' | 'epg'>('m3u');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [tier, setTier] = useState<SourceTier>(2);
  const [rawText, setRawText] = useState('');
  const [xt, setXt] = useState({ host: '', user: '', pass: '' });
  const [epgInput, setEpgInput] = useState(EPG_PRESETS[0].url);
  const [epgPresets, setEpgPresets] = useState<EpgPreset[]>(EPG_PRESETS);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [indexModalOpen, setIndexModalOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [repoPresets, setRepoPresets] = useState<StreamTvPreset[]>(STREAMTV_SOURCE_PRESETS);
  const [repoUpdatedAt, setRepoUpdatedAt] = useState<string | undefined>();
  const [syncingRepo, setSyncingRepo] = useState(false);
  const [rule, setRule] = useState({ pat: '', rep: '' });
  const [svc, setSvc] = useState({ name: '', cmd: 'python', args: '' });
  const fileRef = useRef<HTMLInputElement | null>(null);

  const applyRepoText = (txt: string, epgTxt?: string) => {
    const { presets, epgPresets: nextEpg, updatedAt } = mergeRepoStatusIntoPresets(JSON.parse(txt), epgTxt);
    setRepoPresets(presets); setEpgPresets(nextEpg); setRepoUpdatedAt(updatedAt);
    return { catCount: presets.length, epgCount: nextEpg.length };
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchTextWithMirrors(STREAMTV_STATUS_URL), fetchTextWithMirrors(STREAMTV_EPG_UPSTREAM_URL).catch(() => '')])
      .then(([st, epgTxt]) => { if (active) applyRepoText(st, epgTxt); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const syncRepoCatalog = async () => {
    setSyncingRepo(true);
    try {
      const [st, epgTxt] = await Promise.all([fetchTextWithMirrors(`${STREAMTV_STATUS_URL}?t=${Date.now()}`), fetchTextWithMirrors(`${STREAMTV_EPG_UPSTREAM_URL}?t=${Date.now()}`).catch(() => '')]);
      const { catCount, epgCount } = applyRepoText(st, epgTxt);
      setFeedback(`已同步仓库最新目录（${catCount} 个直播分类 · ${epgCount} 个全网 EPG 节点）`);
    } catch (e) { setFeedback(e instanceof Error ? e.message : '拉取仓库目录失败'); } finally { setSyncingRepo(false); }
  };

  const runTask = async (fn: () => Promise<string>) => {
    setBusy(true); setFeedback(null);
    try { setFeedback(await fn()); } catch (e) { setFeedback(e instanceof Error ? e.message : '操作失败'); } finally { setBusy(false); }
  };
  const subscribedUrls = new Set(sources.map((s) => s.url).filter(Boolean));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="glass-panel rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">配置中心 · 三层互补源架构 & 组播直通</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">支持 Tier1 内网专网源白名单置顶（离家自动滑落公网源）、原生 udp/rtp 组播转单播、拖拽或 Ctrl+V 即播</p>
          </div>
          <button onClick={() => setQrOpen(true)} className="inline-flex items-center gap-1.5 rounded-2xl border border-cyan-500/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"><QrCode className="h-4 w-4" /> 手机扫码推源</button>
        </div>
        <div className="mt-3 inline-flex rounded-2xl bg-[var(--bg-elevated)] p-1">
          {([['m3u', 'M3U / 组播 / 本地'], ['xtream', 'Xtream Codes'], ['epg', 'XMLTV 节目单']] as const).map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${tab === id ? 'bg-blue-600 text-white' : 'text-[var(--text-secondary)]'}`}>{label}</button>
          ))}
        </div>
        {tab === 'm3u' && (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[var(--text-secondary)]">网络环境：</span>
                {([['auto', `自动 (${detectedRegion === 'cn' ? '国内' : '海外'})`], ['cn', '国内 (jsDelivr 优先)'], ['overseas', '海外 (GitHub 直连)']] as const).map(([r, label]) => (
                  <button key={r} onClick={() => setNetworkRegion(r)} className={UI.pill(networkRegion === r)}>{label}</button>
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={verifyOnImport} onChange={(e) => setVerifyOnImport(e.target.checked)} className="accent-blue-600" /> 抓取时并发核实可用性</label>
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={pruneOfflineOnImport} onChange={(e) => setPruneOfflineOnImport(e.target.checked)} className="accent-emerald-500" /> 自动剔除失效线路</label>
                <input value={playerSettings.udpxyBase ?? ''} onChange={(e) => updatePlayerSettings({ udpxyBase: e.target.value })} placeholder="外部软路由 udpxy/rtp2httpd (留空用内置网关)" className="min-w-[230px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs" />
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">streamtv-sources V4 一键订阅（含盒子秒开包 / IPv6 / SPS 真4K{repoUpdatedAt ? ` · ${repoUpdatedAt.slice(0, 16).replace('T', ' ')}` : ''}）：</span>
                <button onClick={() => void syncRepoCatalog()} disabled={syncingRepo || busy} className="inline-flex items-center gap-1 rounded-lg bg-blue-600/15 px-2.5 py-1 text-[11px] font-semibold text-blue-400 hover:bg-blue-600/25 disabled:opacity-50"><RefreshCw className={`h-3 w-3 ${syncingRepo ? 'animate-spin' : ''}`} /> 获取仓库新源</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {repoPresets.map((p) => {
                  const added = subscribedUrls.has(p.url);
                  return (
                    <button key={p.id} disabled={busy} onClick={() => void runTask(async () => { await addM3uSource({ name: p.label, url: p.url, epgUrl: p.epgUrl }); return `${added ? '已刷新' : '已订阅'}「${p.label}」`; })} className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition disabled:opacity-50 ${added ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-blue-500/50'}`}>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${p.tag === '高码' || p.tag === '秒开' ? 'bg-amber-500/20 text-amber-400' : 'bg-blue-500/15 text-blue-400'}`}>{p.tag}</span>
                      <span>{p.label}</span>
                      {p.streams ? <span className="text-[10px] text-[var(--text-muted)] tabular-nums">{p.streams}</span> : null}
                      {added && <Check className="h-3 w-3 text-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-[1fr_210px]">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="源名称 (如：家庭光猫组播内网源 / 公网高码源)" className={UI.input} />
              <select value={tier} onChange={(e) => setTier(Number(e.target.value) as SourceTier)} className={UI.input}>
                {([1, 2, 3] as const).map((t) => <option key={t} value={t}>{TIER_LABELS[t]}</option>)}
              </select>
            </div>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="M3U / TXT 订阅链接 (支持 http / https / rtp:// / udp://)" className={UI.input} />
            <textarea value={rawText} onChange={(e) => setRawText(e.target.value)} rows={3} placeholder="或者粘贴 #EXTM3U / #genre# 内容（包含 rtp://239.x.x.x:port 组播源可直接导入置顶）..." className={UI.input} />
            <div className="flex flex-wrap gap-2">
              <button onClick={() => { if (url.trim() || rawText.trim()) void runTask(async () => { await addM3uSource({ name: name || '自定义订阅源', url: url.trim() || undefined, rawContent: rawText.trim() || undefined, tier }); setName(''); setUrl(''); setRawText(''); return '订阅源已按分层架构导入完成'; }); }} disabled={busy} className={UI.btnPrimary}><Plus className="h-4 w-4" /> 导入订阅源</button>
              <button onClick={() => fileRef.current?.click()} className={UI.btnGhost}><Upload className="h-4 w-4" /> 上传本地 .m3u / .txt</button>
              <input ref={fileRef} type="file" accept=".m3u,.m3u8,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { await addM3uSource({ name: f.name.replace(/\.(m3u8?|txt)$/i, ''), rawContent: await f.text(), tier }); e.target.value = ''; } }} className="hidden" />
              <button onClick={() => setIndexModalOpen(true)} className="inline-flex items-center gap-1.5 rounded-2xl border border-pink-500/30 bg-pink-500/10 px-4 py-2 text-xs font-medium text-pink-400 hover:bg-pink-500/20"><Globe className="h-4 w-4" /> 按台名搜公开索引</button>
            </div>
          </div>
        )}
        {tab === 'xtream' && (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="服务别名" className={UI.input} />
            <input value={xt.host} onChange={(e) => setXt({ ...xt, host: e.target.value })} placeholder="服务器地址 (http://host:port)" className={UI.input} />
            <input value={xt.user} onChange={(e) => setXt({ ...xt, user: e.target.value })} placeholder="用户名" className={UI.input} />
            <input type="password" value={xt.pass} onChange={(e) => setXt({ ...xt, pass: e.target.value })} placeholder="密码" className={UI.input} />
            <button onClick={() => { if (xt.host.trim() && xt.user.trim()) void runTask(async () => { await addXtreamSource({ name: name || 'Xtream 服务', host: xt.host, username: xt.user, password: xt.pass }); return 'Xtream API 频道同步完成'; }); }} disabled={busy} className={`${UI.btnPrimary} sm:col-span-2`}>连接并同步 Xtream 频道</button>
          </div>
        )}
        {tab === 'epg' && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-secondary)]">全网精选与源仓库自动发掘 EPG 节点（支持 .xml / .xml.gz 及逗号多源容灾）：</span>
              <button onClick={() => void syncRepoCatalog()} disabled={syncingRepo || busy} className="inline-flex items-center gap-1 rounded-lg bg-blue-600/15 px-2.5 py-1 text-[11px] font-semibold text-blue-400 hover:bg-blue-600/25 disabled:opacity-50"><RefreshCw className={`h-3 w-3 ${syncingRepo ? 'animate-spin' : ''}`} /> 获取仓库全网 EPG 源</button>
            </div>
            <div className="flex flex-wrap gap-1.5">{epgPresets.map((p) => <button key={p.url} onClick={() => setEpgInput(p.url)} className={UI.pill(epgInput === p.url)}>{p.tag ? `[${p.tag}] ` : ''}{p.label}{p.programmes ? ` (${p.programmes})` : ''}</button>)}</div>
            <div className="flex flex-wrap gap-2">
              <input value={epgInput} onChange={(e) => setEpgInput(e.target.value)} placeholder="XMLTV (.xml / .xml.gz) 地址，支持逗号分隔多源" className={`${UI.input} min-w-[220px] flex-1`} />
              <button disabled={busy} onClick={() => void runTask(async () => `成功解析 ${await refreshEpgFromUrl(epgInput)} 条 EPG 节目单`)} className={`${UI.btnPrimary} shrink-0`}>同步所选源</button>
              <button disabled={busy} onClick={() => void runTask(async () => `多源并发合并完成：共加载 ${await oneClickRefreshEpg()} 条节目预告`)} className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"><RefreshCw className="h-3.5 w-3.5" /> 多源并发合并节目单</button>
            </div>
          </div>
        )}
        {(importVerifyStatus || feedback) && <p className="mt-3 text-xs text-blue-400">{importVerifyStatus || feedback}</p>}
      </div>

      <div className="glass-panel rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h3 className="flex items-center gap-2 text-sm font-bold"><Globe className="h-4 w-4 text-emerald-400" /> 全网自动历寻开放订阅与索引页 (Tier3 应急补充库)</h3><p className="mt-0.5 text-xs text-[var(--text-secondary)]">自动提取网页内嵌订阅链接，经去重与 64 路并发 2-hop 测活后入库</p></div>
          <button onClick={() => void autoDiscoverOpenSources()} disabled={discoverProgress?.running} className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${discoverProgress?.running ? 'animate-spin' : ''}`} /> 一键自动历寻并入库</button>
        </div>
        {discoverProgress && <p className="mt-2 text-xs text-emerald-400">{discoverProgress.stage}</p>}
        <textarea value={indexPagesText} onChange={(e) => setIndexPagesText(e.target.value)} rows={3} className={`${UI.input} mt-3 font-mono text-[11px]`} />
      </div>

      <div className="space-y-2.5">
        <h3 className="flex items-center gap-2 text-sm font-bold"><Database className="h-4 w-4 text-blue-400" /> 已登记订阅源 ({sources.length})</h3>
        {sources.map((src) => (
          <div key={src.id} className="glass-panel flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-2xl p-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold">{src.name}</span><span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] uppercase">{src.type.replace('_', ' ')}</span>{src.status === 'error' && <span className="text-[11px] text-red-400">{src.errorMessage}</span>}</div>
              {src.url && <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{src.url}</div>}
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                <span>{src.channelCount} 个频道</span>
                <select value={src.tier ?? 2} onChange={(e) => setSourceTier(src.id, Number(e.target.value) as SourceTier)} className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 text-xs">
                  {([1, 2, 3] as const).map((t) => <option key={t} value={t}>{TIER_LABELS[t]}</option>)}
                </select>
                <label className="inline-flex items-center gap-1">刷新：<select value={src.autoRefreshHours} onChange={(e) => setSourceRefreshHours(src.id, Number(e.target.value))} className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 text-xs"><option value={0}>关闭</option><option value={3}>每 3h</option><option value={6}>每 6h</option><option value={12}>每 12h</option><option value={24}>每 24h</option></select></label>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button onClick={() => toggleSourceEnabled(src.id)} className={`rounded-xl px-2.5 py-1.5 text-xs font-medium ${src.enabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'}`}>{src.enabled ? '已启用' : '已停用'}</button>
              {src.url && <button onClick={() => void refreshSource(src.id)} className="rounded-xl bg-[var(--bg-elevated)] p-2 hover:bg-[var(--bg-hover)]"><RefreshCw className={`h-3.5 w-3.5 ${src.status === 'syncing' ? 'animate-spin text-blue-400' : ''}`} /></button>}
              <button onClick={() => removeSource(src.id)} className="rounded-xl bg-[var(--bg-elevated)] p-2 text-red-400 hover:bg-red-500/15"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-4 sm:p-6">
        <h3 className="flex items-center gap-2 text-sm font-bold"><Scissors className="h-4 w-4 text-cyan-400" /> 台名清洗规则 (TiviMate Channel Names Editor)</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_180px_auto]">
          <input value={rule.pat} onChange={(e) => setRule({ ...rule, pat: e.target.value })} placeholder="匹配正则 (如 ^HK\s*\|\s*)" className={UI.input} />
          <input value={rule.rep} onChange={(e) => setRule({ ...rule, rep: e.target.value })} placeholder="替换为 (留空即删除)" className={UI.input} />
          <button onClick={() => { if (rule.pat.trim()) { addCleanerRule({ pattern: rule.pat.trim(), replacement: rule.rep, isRegex: true, enabled: true }); setRule({ pat: '', rep: '' }); } }} className={UI.btnPrimary}>添加规则</button>
        </div>
        <div className="mt-3 space-y-1.5">{cleanerRules.map((r) => <div key={r.id} className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs"><code className={r.enabled ? '' : 'line-through opacity-50'}>/{r.pattern}/gi → "{r.replacement}"</code><div className="flex gap-2"><button onClick={() => toggleCleanerRule(r.id)} className="text-blue-400">{r.enabled ? '停用' : '启用'}</button><button onClick={() => removeCleanerRule(r.id)} className="text-red-400">删除</button></div></div>)}</div>
      </div>

      {!isMobileRuntime() && <div className="glass-panel rounded-3xl p-4 sm:p-6">
        <h3 className="flex items-center gap-2 text-sm font-bold"><Terminal className="h-4 w-4 text-purple-400" /> 本地聚合脚本与自定义代理服务</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-[150px_110px_1fr_auto]">
          <input value={svc.name} onChange={(e) => setSvc({ ...svc, name: e.target.value })} placeholder="服务名称" className={UI.input} />
          <input value={svc.cmd} onChange={(e) => setSvc({ ...svc, cmd: e.target.value })} placeholder="python / node" className={UI.input} />
          <input value={svc.args} onChange={(e) => setSvc({ ...svc, args: e.target.value })} placeholder="参数 (如 -m http.server 35455)" className={UI.input} />
          <button onClick={() => { if (svc.name.trim()) { addScriptService({ name: svc.name.trim(), command: svc.cmd.trim() || 'python', args: svc.args, port: 35455, lanEnabled: false, playlistEndpoint: '/live.m3u' }); setSvc({ ...svc, name: '', args: '' }); } }} className={UI.btnPrimary}>添加服务</button>
        </div>
        <div className="mt-3 space-y-2">{scriptServices.map((s) => <div key={s.id} className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs"><div><div className="font-semibold">{s.name}</div><div className="text-[11px] text-[var(--text-muted)]">{s.command} {s.args}</div></div><div className="flex items-center gap-2"><button onClick={() => void toggleScriptService(s.id)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${s.running ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-600 text-white'}`}><Play className="h-3 w-3" /> {s.running ? '停止' : '启动'}</button><button onClick={() => void removeScriptService(s.id)} className="text-red-400">删除</button></div></div>)}</div>
      </div>}
      <PublicIndexModal open={indexModalOpen} onClose={() => setIndexModalOpen(false)} />
      <RemoteModal open={qrOpen} onClose={() => setQrOpen(false)} />
    </div>
  );
};
