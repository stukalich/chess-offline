// Простые линейные иконки в одном стиле (stroke 2, скругления)
import type { ReactNode } from 'react'

const Svg = ({ children, size = 22 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

export const IconPlus = () => <Svg><path d="M12 5v14M5 12h14" /></Svg>
export const IconQr = () => (
  <Svg>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <path d="M14 14h3v3M21 14v.01M14 21h3M21 18v3h-1" />
  </Svg>
)
export const IconUsers = () => (
  <Svg>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.8 2.8 2.6 3 5.2" />
  </Svg>
)
export const IconBack = () => <Svg><path d="M15 18l-6-6 6-6" /></Svg>
export const IconChevron = () => <Svg size={18}><path d="M9 18l6-6-6-6" /></Svg>
export const IconCamera = () => (
  <Svg>
    <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <circle cx="12" cy="13.5" r="3.5" />
  </Svg>
)
export const IconFlag = () => <Svg><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></Svg>
export const IconHandshake = () => (
  <Svg>
    <path d="M3 12h4l4-4 4 4h6" />
    <path d="M7 12l3 3a1.5 1.5 0 0 0 2.1 0l.4-.4M14 15l1 1a1.5 1.5 0 0 0 2.1 0L21 12" />
  </Svg>
)
export const IconFlip = () => <Svg><path d="M7 4v16M7 4L4 7M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3" /></Svg>
export const IconExit = () => (
  <Svg>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
    <path d="M10 16l-4-4 4-4M6 12h10" />
  </Svg>
)
export const IconClock = () => <Svg size={18}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>
export const IconWifi = () => (
  <Svg size={18}>
    <path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a4.8 4.8 0 0 1 6.4 0" />
    <circle cx="12" cy="19.5" r=".6" fill="currentColor" />
  </Svg>
)
export const IconSpark = () => (
  <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
    <path d="M34 8c1.6 9 5 12.4 14 14-9 1.6-12.4 5-14 14-1.6-9-5-12.4-14-14 9-1.6 12.4-5 14-14z" fill="currentColor" />
    <path d="M14 32c.8 4.4 2.5 6.1 7 7-4.5.8-6.2 2.5-7 7-.8-4.5-2.5-6.2-7-7 4.5-.9 6.2-2.6 7-7z" fill="#fff" opacity=".9" />
  </svg>
)

/** Фон шапки: «топографические» линии и маршрут из точек */
export const HeroPattern = () => (
  <svg className="hero-pattern" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="1.2">
      <path d="M-20 200c60-40 110-30 160-60s90-80 160-70 90 30 130 10" />
      <path d="M-20 225c70-35 120-25 170-55s100-75 165-62 85 32 125 12" />
      <path d="M-20 250c75-30 130-20 180-50s105-70 170-55 80 30 120 12" />
      <path d="M40 -10c20 40 70 50 90 90s-10 70 30 100" />
      <path d="M70 -10c20 40 70 50 90 90s-10 70 30 100" />
    </g>
    <path d="M250 40c30 10 40 40 70 45s40 30 60 40" fill="none" stroke="rgba(255,206,110,.55)"
      strokeWidth="1.6" strokeDasharray="2 6" strokeLinecap="round" />
    <g fill="#ffce6e">
      <circle cx="250" cy="40" r="3" opacity=".8" />
      <circle cx="320" cy="85" r="3" opacity=".8" />
      <circle cx="380" cy="125" r="3" opacity=".8" />
    </g>
  </svg>
)

export const IconFirst = () => <Svg size={20}><path d="M6 5v14M18 6l-7 6 7 6" /></Svg>
export const IconPrev = () => <Svg size={20}><path d="M15 6l-6 6 6 6" /></Svg>
export const IconNext = () => <Svg size={20}><path d="M9 6l6 6-6 6" /></Svg>
export const IconLast = () => <Svg size={20}><path d="M18 5v14M6 6l7 6-7 6" /></Svg>
export const IconSound = () => (
  <Svg size={18}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />
  </Svg>
)
export const IconMute = () => (
  <Svg size={18}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M16 9.5l5 5M21 9.5l-5 5" />
  </Svg>
)
