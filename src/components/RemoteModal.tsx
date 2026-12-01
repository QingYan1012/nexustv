import React from 'react';
import { ChevronDown, ChevronUp, Pause, Play, QrCode, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

interface RemoteModalProps {
  open: boolean;
  onClose: () => void;
}

export const RemoteModal: React.FC<RemoteModalProps> = ({ open, onClose }) => {
  const activeRoute = useAppStore((s) => s.activeRoute);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const setIsPlaying = useAppStore((s) => s.setIsPlaying);
  const zapChannel = useAppStore((s) => s.zapChannel);
  const playerSettings = useAppStore((s) => s.playerSettings);
  const updatePlayerSettings = useAppStore((s) => s.updatePlayerSettings);

  if (!open) return null;

  const remoteUrl = `${window.location.origin}/?remote=1`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-sm rounded-3xl p-5 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-cyan-400" />
            <h3 className="text-base font-bold">手机扫码遥控器 (IPTVnator)</h3>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
          <div className="flex h-32 w-32 items-center justify-center rounded-2xl bg-white p-2 text-slate-900">
            <QrCode className="h-24 w-24" />
          </div>
          <p className="mt-3 text-xs text-slate-300">
            同一局域网手机浏览器访问以下地址即可遥控换台：
          </p>
          <code className="mt-1.5 rounded-lg bg-black/40 px-2.5 py-1 text-[11px] text-cyan-300 select-all">
            {remoteUrl}
          </code>
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="mb-2 text-center text-xs text-slate-400">
            当前：{activeRoute?.name ?? '未在播放'}
          </div>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => zapChannel('prev')}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs hover:bg-white/20"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold hover:bg-blue-500"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
            </button>
            <button
              onClick={() => zapChannel('next')}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs hover:bg-white/20"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
            <button
              onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs hover:bg-white/20"
            >
              {playerSettings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
