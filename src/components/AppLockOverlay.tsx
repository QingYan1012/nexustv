import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const AppLockOverlay: React.FC = () => {
  const pinLocked = useAppStore((s) => s.pinLocked);
  const pinLockoutUntil = useAppStore((s) => s.pinLockoutUntil);
  const unlockWithPin = useAppStore((s) => s.unlockWithPin);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!pinLocked) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const waitSec = Math.ceil((pinLockoutUntil - Date.now()) / 1000);
    if (waitSec > 0) return setError(`尝试次数过多，请 ${waitSec} 秒后再试`);
    if (!(await unlockWithPin(input))) {
      const nextWait = Math.ceil((useAppStore.getState().pinLockoutUntil - Date.now()) / 1000);
      setError(nextWait > 0 ? `连续错误 5 次，已锁定 ${nextWait} 秒` : 'PIN 码不正确');
      setInput('');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0B0D12]/95 p-4 backdrop-blur-2xl">
      <form onSubmit={submit} className="glass-panel w-full max-w-xs rounded-3xl p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-400"><Lock className="h-6 w-6" /></div>
        <h2 className="text-base font-bold text-white">NexusTV 已锁定</h2>
        <p className="mt-1 text-xs text-slate-400">请输入 PIN 码解锁（SHA-256 应用锁）</p>
        <input type="password" autoFocus maxLength={8} value={input} onChange={(e) => { setError(null); setInput(e.target.value); }} placeholder="输入 PIN" className="mt-4 w-full rounded-xl border border-white/15 bg-black/40 px-4 py-2.5 text-center text-base tracking-[0.4em] text-white focus:border-blue-500 focus:outline-none" />
        {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
        <button type="submit" className="mt-4 w-full rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500">解锁进入</button>
      </form>
    </div>
  );
};
