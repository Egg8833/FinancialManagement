import { useId } from 'react';

/** 資產羅盤品牌圖示(與 src/app/icon.svg 相同圖樣) */
export function BrandLogo({ className = 'w-9 h-9' }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gradientId})`} />
      <circle cx="32" cy="32" r="20" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="3" />
      <path d="M32 15.5v3M32 45.5v3M15.5 32h3M45.5 32h3" stroke="#fff" strokeOpacity=".55" strokeWidth="2.5" strokeLinecap="round" />
      <g transform="rotate(45 32 32)">
        <path d="M32 13.5 37 32H27z" fill="#fff" />
        <path d="M27 32h10l-5 18.5z" fill="#fff" fillOpacity=".45" />
      </g>
      <circle cx="32" cy="32" r="3" fill="#4f46e5" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}
