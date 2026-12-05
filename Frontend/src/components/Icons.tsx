import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

export const CrestMark = (props: IconProps) => (
  <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" {...props}>
    <rect width="28" height="28" rx="6" className="fill-accent" />
    <path
      d="M5.5 20.5L11.2 11.2L15.4 17.1L18.4 12.8L22.5 20.5H5.5Z"
      className="fill-accent-ink"
    />
    <circle cx="20.5" cy="7.5" r="2.3" fill="#e6533c" />
  </svg>
)

export const ShieldCheckIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <path d="M10 2.5L16 5v4.6c0 3.7-2.5 6.8-6 7.9-3.5-1.1-6-4.2-6-7.9V5l6-2.5Z" />
    <path d="m7.5 10.2 1.7 1.7 3.4-3.6" />
  </svg>
)

export const MapPinIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <path d="M10 17.2s5.2-4.4 5.2-8.5a5.2 5.2 0 1 0-10.4 0c0 4.1 5.2 8.5 5.2 8.5Z" />
    <circle cx="10" cy="8.7" r="1.8" />
  </svg>
)

export const MailIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <rect x="2.8" y="4.5" width="14.4" height="11" rx="2" />
    <path d="m3.5 5.5 6.5 5 6.5-5" />
  </svg>
)

export const ArrowDownIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <path d="M10 4.2v11.6M5.5 11.5 10 16l4.5-4.5" />
  </svg>
)

export const SunIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <circle cx="10" cy="10" r="3.5" />
    <path d="M10 2.5v1.8M10 15.7v1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M2.5 10h1.8M15.7 10h1.8M4.7 15.3 6 14M14 6l1.3-1.3" />
  </svg>
)

export const MoonIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <path d="M16.2 12.1A6.5 6.5 0 0 1 7.9 3.8a6.7 6.7 0 1 0 8.3 8.3Z" />
  </svg>
)
