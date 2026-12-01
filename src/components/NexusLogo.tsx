import React from 'react';

interface NexusLogoProps {
  size?: number;
  showWordmark?: boolean;
  compact?: boolean;
  className?: string;
}

export const NexusLogo: React.FC<NexusLogoProps> = ({
  size = 34,
  showWordmark = true,
  compact = false,
  className = '',
}) => {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_4px_12px_rgba(59,130,246,0.3)]"
      >
        <defs>
          <linearGradient id="nexusBg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="nexusAccent" x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="55%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
          <linearGradient id="nexusPlay" x1="26" y1="22" x2="44" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#BAE6FD" />
          </linearGradient>
        </defs>
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="15"
          fill="url(#nexusBg)"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1.5"
        />
        <path
          d="M17 45V19C17 17.8954 17.8954 17 19 17H22.5C23.4 17 24.2 17.45 24.7 18.2L39.3 40.8V19C39.3 17.8954 40.1954 17 41.3 17H45C46.1046 17 47 17.8954 47 19V45C47 46.1046 46.1046 47 45 47H41.5C40.6 47 39.8 46.55 39.3 45.8L24.7 23.2V45C24.7 46.1046 23.8046 47 22.7 47H19C17.8954 47 17 46.1046 17 45Z"
          fill="url(#nexusAccent)"
        />
        <path
          d="M29.5 27.6C29.5 26.8 30.35 26.3 31.05 26.7L37.8 30.6C38.5 31 38.5 32 37.8 32.4L31.05 36.3C30.35 36.7 29.5 36.2 29.5 35.4V27.6Z"
          fill="url(#nexusPlay)"
        />
        <circle cx="49" cy="15" r="3.2" fill="#EF4444" />
      </svg>

      {showWordmark && !compact && (
        <div className="flex flex-col leading-none">
          <div className="flex items-center gap-1.5">
            <span className="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
              Nexus<span className="text-blue-500">TV</span>
            </span>
            <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-blue-400">
              PRO
            </span>
          </div>
          <span className="mt-0.5 text-[10px] font-medium tracking-wide text-[var(--text-muted)]">
            UNIFIED IPTV
          </span>
        </div>
      )}
    </div>
  );
};
