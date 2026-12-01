import React, { useEffect, useState } from 'react';
import { AlertTriangle, Cast, RefreshCw, Tv, X } from 'lucide-react';
import {
  castDlnaStream,
  discoverDlnaDevices,
  type DlnaDeviceInfo,
} from '../utils/tauriBridge';
import type { ChannelRoute } from '../types/iptv';

interface CastModalProps {
  open: boolean;
  onClose: () => void;
  route: ChannelRoute;
  streamUrl: string;
}

export const CastModal: React.FC<CastModalProps> = ({ open, onClose, route, streamUrl }) => {
  const [devices, setDevices] = useState<DlnaDeviceInfo[]>([]);
  const [scanning, setScanning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const scan = async () => {
    setScanning(true);
    setStatusMsg(null);
    try {
      const list = await discoverDlnaDevices();
      setDevices(list);
      if (list.length === 0) setStatusMsg('未发现局域网 DLNA 渲染器，请确认设备与本机在同一 Wi-Fi');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : '扫描失败');
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (open) scan();
  }, [open]);

  if (!open) return null;

  const hasCustomHeaders = Boolean(route.userAgent || route.referrer);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-md rounded-3xl p-5 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cast className="h-5 w-5 text-blue-400" />
            <h3 className="text-base font-bold">DLNA 局域网投屏</h3>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={scan}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
              title="重新扫描"
            >
              <RefreshCw className={`h-4 w-4 ${scanning ? 'animate-spin text-blue-400' : ''}`} />
            </button>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {hasCustomHeaders && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              当前频道包含自定义 User-Agent / Referer 请求头，部分电视 DLNA 渲染器可能无法直接携带该请求头播放（承接 StreamTV 投屏提示）。
            </span>
          </div>
        )}

        <div className="space-y-2">
          {devices.map((dev) => (
            <button
              key={dev.id}
              onClick={async () => {
                setStatusMsg(`正在投送至 ${dev.friendly_name}...`);
                try {
                  await castDlnaStream({
                    controlUrl: dev.control_url,
                    streamUrl,
                    title: route.name,
                  });
                  setStatusMsg(`已投送「${route.name}」至 ${dev.friendly_name}`);
                } catch (err) {
                  setStatusMsg(err instanceof Error ? err.message : '投屏失败');
                }
              }}
              className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-left transition hover:border-blue-400/50 hover:bg-blue-500/15"
            >
              <div className="flex items-center gap-3">
                <Tv className="h-5 w-5 text-cyan-400" />
                <div>
                  <div className="text-sm font-semibold">{dev.friendly_name}</div>
                  <div className="text-[11px] text-slate-400">{dev.host}</div>
                </div>
              </div>
              <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold">投屏</span>
            </button>
          ))}
        </div>

        {statusMsg && (
          <p className="mt-3 text-center text-xs text-slate-300">{statusMsg}</p>
        )}
      </div>
    </div>
  );
};
