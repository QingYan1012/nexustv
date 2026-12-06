import React from 'react';

export const NexusLogo: React.FC<{ size?: number; showWordmark?: boolean; compact?: boolean; className?: string }> = ({
  size = 34, showWordmark = true, compact = false, className = '',
}) => (
  <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className="shrink-0 drop-shadow-[0_4px_12px_rgba(59,130,246,0.3)]">
      <defs>
        <linearGradient id="nexusBg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#0F172A" /><stop offset="100%" stopColor="#1E293B" /></linearGradient>
        <linearGradient id="nexusAccent" x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#3B82F6" /><stop offset="55%" stopColor="#06B6D4" /><stop offset="100%" stopColor="#22D3EE" /></linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="15" fill="url(#nexusBg)" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
      <path d="M17 45V19a2 2 0 0 1 2-2h3.5c.9 0 1.7.45 2.2 1.2L39.3 40.8V19a2 2 0 0 1 2-2H45a2 2 0 0 1 2 2v26a2 2 0 0 1-2 2h-3.5c-.9 0-1.7-.45-2.2-1.2L24.7 23.2V45a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2Z" fill="url(#nexusAccent)" />
      <path d="M29.5 27.6c0-.8.85-1.3 1.55-.9l6.75 3.9c.7.4.7 1.4 0 1.8l-6.75 3.9c-.7.4-1.55-.1-1.55-.9v-7.8Z" fill="#E0F2FE" />
      <circle cx="49" cy="15" r="3.2" fill="#EF4444" />
    </svg>
    {showWordmark && !compact && (
      <div className="flex flex-col leading-none">
        <div className="flex items-center gap-1.5">
          <span className="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">Nexus<span className="text-blue-500">TV</span></span>
          <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-blue-400">PRO</span>
        </div>
        <span className="mt-0.5 text-[10px] font-medium tracking-wide text-[var(--text-muted)]">UNIFIED IPTV</span>
      </div>
    )}
  </div>
);
