import { useId } from 'react'

// Contours of two overlapping fans. The drawing is static, including in reduced motion.
export function Waves() {
  const id = useId().replaceAll(':', '')
  return (
    <svg className="contours" viewBox="0 0 1440 740" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0%" x2="100%" y1="100%" y2="0%">
          <stop stopColor="#5eceff" stopOpacity="0" />
          <stop offset=".42" stopColor="#3674fc" />
          <stop offset=".78" stopColor="#4972ed" />
          <stop offset="1" stopColor="#5bbfff" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={'url(#' + id + ')'} strokeWidth=".85">
        {Array.from({ length: 35 }, (_, i) => (
          <path
            key={i}
            opacity={0.12 + i * 0.011}
            d={
              'M 170 ' +
              (755 + i * 3) +
              ' C 780 ' +
              (740 - i * 9) +
              ' 940 ' +
              (50 + i * 21) +
              ' 1520 ' +
              (15 + i * 12)
            }
          />
        ))}
        {Array.from({ length: 27 }, (_, i) => (
          <path
            key={i}
            opacity={0.14 + i * 0.009}
            d={
              'M 320 ' +
              (800 - i * 5) +
              ' C 825 ' +
              (260 + i * 12) +
              ' 1040 ' +
              (820 - i * 10) +
              ' 1490 ' +
              (300 + i * 12)
            }
          />
        ))}
      </g>
    </svg>
  )
}
