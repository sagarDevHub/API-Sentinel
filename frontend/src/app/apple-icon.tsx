import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#09090b',
      }}
    >
      <svg width="136" height="136" viewBox="0 0 32 32" fill="none">
        <path
          d="M7.6 11.5 A9.5 9.5 0 0 1 24.4 11.5"
          stroke="#38bdf8"
          strokeOpacity="0.65"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M24.4 20.5 A9.5 9.5 0 0 1 7.6 20.5"
          stroke="#38bdf8"
          strokeOpacity="0.65"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M5.5 16 H10.2 L13 10.6 L17 21.4 L19.8 14.2 L21.6 16 H26.5"
          stroke="#38bdf8"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24.4" cy="11.5" r="2.3" fill="#34d399" />
      </svg>
    </div>,
    { ...size }
  );
}
