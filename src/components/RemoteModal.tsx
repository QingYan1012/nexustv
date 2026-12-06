import React from 'react';
import { ChevronDown, ChevronUp, Pause, Play, QrCode, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';

export const RemoteModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { activeRoute, isPlaying, setIsPlaying, zapChannel, playerSettings, updatePlayerSettings } = useAppStore(
    useShallow((s) => ({
      activeRoute: s.activeRoute, isPlaying: s.isPlaying, setIsPlaying: s.setIsPlaying,
      zapChannel: s.zapChannel, playerSettings: s.playerSettings, updatePlayerSettings: s.updatePlayerSettings,
    })),
  );

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-sm" title={<><Smartphone className="h-5 w-5 text-cyan-400" /><span>手机扫码遥控器</span></>}>
      <div className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-center">
        <div className="flex h-28 w-28 items-center justify-center rounded-2xl bg-white p-2 text-slate-900"><QrCode className="h-20 w-20" /></div>
        <p className="mt-2.5 text-xs text-[var(--text-secondary)]">当前播放：{activeRoute ? activeRoute.name : '待机中'}</p>
        <code className="mt-1 text-[11px] text-cyan-400">{`${window.location.origin}/?remote=1`}</code>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        <button onClick={() => zapChannel('prev')} className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs hover:bg-[var(--bg-hover)]"><ChevronUp className="h-4 w-4" />上一台</button>
        <button onClick={() => setIsPlaying(!isPlaying)} className="flex flex-col items-center gap-1 rounded-xl bg-blue-600 py-2.5 text-xs text-white hover:bg-blue-500">{isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{isPlaying ? '暂停' : '播放'}</button>
        <button onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })} className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs hover:bg-[var(--bg-hover)]">{playerSettings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}静音</button>
        <button onClick={() => zapChannel('next')} className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs hover:bg-[var(--bg-hover)]"><ChevronDown className="h-4 w-4" />下一台</button>
      </div>
    </Modal>
  );
};
