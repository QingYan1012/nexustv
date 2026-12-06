import React, { useEffect, useState } from 'react';
import { AlertTriangle, Cast, RefreshCw, Tv } from 'lucide-react';
import type { ChannelRoute } from '../types/iptv';
import { castDlnaStream, discoverDlnaDevices, type DlnaDeviceInfo } from '../utils/tauriBridge';
import { Modal } from './Modal';

export const CastModal: React.FC<{ open: boolean; onClose: () => void; route: ChannelRoute; streamUrl: string }> = ({ open, onClose, route, streamUrl }) => {
  const [devices, setDevices] = useState<DlnaDeviceInfo[]>([]);
  const [scanning, setScanning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const scan = async () => {
    setScanning(true);
    setStatusMsg(null);
    try {
      const list = await discoverDlnaDevices();
      setDevices(list);
      if (!list.length) setStatusMsg('未发现局域网 DLNA 渲染器，请确认处于同一 Wi-Fi');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : '扫描失败');
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    discoverDlnaDevices()
      .then((list) => { if (active) { setDevices(list); setStatusMsg(list.length ? null : '未发现局域网 DLNA 渲染器'); } })
      .catch((e) => { if (active) setStatusMsg(e instanceof Error ? e.message : '扫描失败'); });
    return () => { active = false; };
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title={<><Cast className="h-5 w-5 text-blue-400" /><span>DLNA 局域网投屏</span></>}>
      {Boolean(route.userAgent || route.referrer) && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>该线路携带防盗链请求头（UA/Referer），部分电视直接拉流可能受限。</span>
        </div>
      )}
      <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
        <span>目标流：{route.name}</span>
        <button onClick={scan} disabled={scanning} className="inline-flex items-center gap-1 text-blue-400 hover:underline">
          <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} /> 重新扫描
        </button>
      </div>
      <div className="space-y-2">
        {devices.map((dev) => (
          <button
            key={dev.id}
            onClick={async () => {
              try { await castDlnaStream({ controlUrl: dev.control_url, streamUrl, title: route.name }); setStatusMsg(`已投送至 ${dev.friendly_name}`); }
              catch (e) { setStatusMsg(e instanceof Error ? e.message : '投屏失败'); }
            }}
            className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-left hover:border-blue-500/50"
          >
            <div className="flex items-center gap-2.5">
              <Tv className="h-4 w-4 text-blue-400" />
              <div>
                <div className="text-xs font-semibold">{dev.friendly_name}</div>
                <div className="text-[11px] text-[var(--text-muted)]">{dev.host}</div>
              </div>
            </div>
            <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white">推送播放</span>
          </button>
        ))}
      </div>
      {statusMsg && <p className="mt-3 text-center text-xs text-blue-400">{statusMsg}</p>}
    </Modal>
  );
};
