import { ImageResponse } from 'next/og';

export const alt = 'RouteWatch — Multi-tenant API Monitoring & Analytics';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '72px',
        background: '#09090b',
        color: '#fafafa',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
        <div
          style={{
            width: '72px',
            height: '72px',
            borderRadius: '18px',
            background: '#0f172a',
            border: '2px solid rgba(56,189,248,0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg width="52" height="52" viewBox="0 0 32 32" fill="none">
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
        </div>
        <div
          style={{ display: 'flex', fontSize: '42px', fontWeight: 700, letterSpacing: '-0.02em' }}
        >
          Route<span style={{ color: '#38bdf8' }}>Watch</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '920px' }}>
        <div
          style={{ fontSize: '64px', fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.03em' }}
        >
          Monitor every route. Spot spikes before users do.
        </div>
        <div style={{ fontSize: '26px', color: '#a1a1aa' }}>
          Multi-tenant API telemetry · Express · RabbitMQ · PostgreSQL · MongoDB
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          fontSize: '20px',
          color: '#34d399',
        }}
      >
        <div
          style={{
            width: '12px',
            height: '12px',
            borderRadius: '999px',
            background: '#34d399',
          }}
        />
        Async ingestion · Scoped API keys · Hourly rollups
      </div>
    </div>,
    { ...size }
  );
}
