import { useId } from 'react'

// Contours in an original flow field. The same geometry scales across the hero and account pages.
export function Waves() {
  const id = useId().replaceAll(':', '')
  return (
    <svg className="waves" viewBox="0 0 1600 760" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#8f84fe" stopOpacity=".48" />
          <stop offset=".22" stopColor="#967cff" stopOpacity=".06" />
          <stop offset=".54" stopColor="#7252ff" stopOpacity=".6" />
          <stop offset=".76" stopColor="#9676ff" stopOpacity=".38" />
          <stop offset="1" stopColor="#6b49fa" stopOpacity=".9" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={'url(#' + id + ')'}>
        {Array.from({ length: 57 }, (_, i) => {
          const t = i / 56
          const d =
            'M -50 ' +
            (535 + 260 * t) +
            ' C 270 ' +
            (736 - 138 * t) +
            ' 418 ' +
            (730 + 155 * t) +
            ' 745 ' +
            (560 + 165 * t) +
            ' S 1240 ' +
            (515 + 345 * t) +
            ' 1650 ' +
            (100 + 340 * t)
          return (
            <path
              key={i}
              d={d}
              strokeWidth={i % 4 === 0 ? 1.6 : 0.86}
              strokeLinecap="round"
              strokeDasharray={i % 4 === 0 ? '0.1 6.8' : undefined}
              opacity={i % 4 === 0 ? 0.9 : 0.33}
            />
          )
        })}
        {Array.from({ length: 36 }, (_, i) => {
          const t = i / 35
          return (
            <path
              key={i}
              d={
                'M 470 800 C 840 ' +
                (420 + 355 * t) +
                ' 1230 ' +
                (870 - 530 * t) +
                ' 1690 ' +
                (355 - 290 * t)
              }
              strokeWidth="2.4"
              strokeDasharray=".1 9.8"
              strokeLinecap="round"
              opacity={0.68 - t * 0.38}
            />
          )
        })}
      </g>
    </svg>
  )
}
