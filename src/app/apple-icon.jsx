import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};

export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(145deg, #3B82F6 0%, #1D4ED8 100%)',
          borderRadius: '40px',
        }}
      >
        <svg width="144" height="144" viewBox="0 0 64 64" fill="none">
          <path
            d="M15 50C21 54 27 52 32 47"
            stroke="#BFDBFE"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="15" cy="50" r="3.5" fill="#FFFFFF" />
          <path
            d="M32 9C23.163 9 16 16.05 16 24.74C16 34.92 28.08 44.36 30.86 46.42C31.54 46.92 32.46 46.92 33.14 46.42C35.92 44.36 48 34.92 48 24.74C48 16.05 40.837 9 32 9Z"
            fill="#FFFFFF"
          />
          <path
            d="M23.5 24.5L25.1 19.6C25.44 18.56 26.41 17.85 27.51 17.85H36.49C37.59 17.85 38.56 18.56 38.9 19.6L40.5 24.5V29.8C40.5 30.46 39.96 31 39.3 31H38.1C37.44 31 36.9 30.46 36.9 29.8V28.7H27.1V29.8C27.1 30.46 26.56 31 25.9 31H24.7C24.04 31 23.5 30.46 23.5 29.8V24.5Z"
            fill="#2563EB"
          />
          <path d="M26.4 23.4L27.45 20.15H36.55L37.6 23.4H26.4Z" fill="#DBEAFE" />
          <circle cx="26.8" cy="26.1" r="1.25" fill="#FFFFFF" />
          <circle cx="37.2" cy="26.1" r="1.25" fill="#FFFFFF" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
