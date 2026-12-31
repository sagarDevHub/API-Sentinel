'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils';

interface RouteWatchMarkProps {
  className?: string;
  size?: number;
}

export function RouteWatchMark({ className, size = 32 }: RouteWatchMarkProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `rw-bg-${uid}`;
  const pulseId = `rw-pulse-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#111827" />
          <stop offset="100%" stopColor="#09090b" />
        </linearGradient>
        <linearGradient
          id={pulseId}
          x1="5.5"
          y1="16"
          x2="26.5"
          y2="16"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="65%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>

      {/* Tile */}
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" fill={`url(#${bgId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="7.25"
        stroke="#38bdf8"
        strokeOpacity="0.32"
        strokeWidth="1.25"
      />

      {/* Split watch ring */}
      <path
        d="M7.6 11.5 A9.5 9.5 0 0 1 24.4 11.5"
        stroke="#38bdf8"
        strokeOpacity="0.55"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M24.4 20.5 A9.5 9.5 0 0 1 7.6 20.5"
        stroke="#38bdf8"
        strokeOpacity="0.55"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Telemetry route pulse */}
      <path
        d="M5.5 16 H10.2 L13 10.6 L17 21.4 L19.8 14.2 L21.6 16 H26.5"
        stroke={`url(#${pulseId})`}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Live ping dot */}
      <circle cx="24.4" cy="11.5" r="2.2" fill="#34d399" />
    </svg>
  );
}

interface RouteWatchLogoProps {
  size?: number;
  className?: string;
  textClassName?: string;
  showWordmark?: boolean;
}

export function RouteWatchLogo({
  size = 30,
  className,
  textClassName,
  showWordmark = true,
}: RouteWatchLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <RouteWatchMark size={size} />
      {showWordmark && (
        <span
          className={cn('text-base font-semibold tracking-tight text-foreground', textClassName)}
        >
          Route<span className="text-sky-400">Watch</span>
        </span>
      )}
    </span>
  );
}
