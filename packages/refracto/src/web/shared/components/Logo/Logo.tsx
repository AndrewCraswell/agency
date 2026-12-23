import { useId } from "react"

export interface LogoProps {
  size?: number
}

/** Two pictures laid over each other, before and after. */
export function Logo({ size = 26 }: LogoProps) {
  const id = useId()

  return (
    <svg data-custom="logo" width={size} height={size} viewBox="0 0 26 26" aria-hidden>
      <defs>
        <linearGradient id={`${id}before`} x2="1" y2="1">
          <stop stopColor="#2899f5" />
          <stop offset="1" stopColor="#0f6cbd" />
        </linearGradient>
        <linearGradient id={`${id}after`} x2="1" y2="1">
          <stop stopColor="#8a6fe8" />
          <stop offset="1" stopColor="#c239b3" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="15" height="15" rx="4" fill={`url(#${id}before)`} />
      <rect x="9" y="9" width="15" height="15" rx="4" fill={`url(#${id}after)`} />
      <path d="M9 13a4 4 0 0 1 4-4h4v4a4 4 0 0 1-4 4H9z" fill="#fff" fillOpacity=".92" />
    </svg>
  )
}
