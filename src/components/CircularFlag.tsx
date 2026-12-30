import { useId } from 'react'

interface CircularFlagProps {
  countryCode: string
  size?: number
  className?: string
  title?: string
}

/**
 * 与 AirTrace 同源的纯矢量圆形国旗徽章（零 Emoji 跨系统渲染差异），
 * 覆盖常用旅行目的地国家，未知国家自动优雅降级为 ISO 双字标。
 */
export function CircularFlag({
  countryCode,
  size = 24,
  className = '',
  title,
}: CircularFlagProps) {
  const uid = useId().replace(/:/g, '')
  const clipId = `flag-clip-${uid}`
  const code = countryCode.toUpperCase()

  const renderArtwork = () => {
    switch (code) {
      case 'CN':
        return (
          <>
            <rect width="32" height="32" fill="#DE2910" />
            <polygon
              fill="#FFDE00"
              points="9.5,7.2 10.6,10.5 14.1,10.5 11.3,12.5 12.4,15.8 9.5,13.8 6.6,15.8 7.7,12.5 4.9,10.5 8.4,10.5"
            />
            <circle cx="16.4" cy="7.2" r="1.25" fill="#FFDE00" />
            <circle cx="18.6" cy="10.1" r="1.25" fill="#FFDE00" />
            <circle cx="18.6" cy="13.8" r="1.25" fill="#FFDE00" />
            <circle cx="16.4" cy="16.7" r="1.25" fill="#FFDE00" />
          </>
        )
      case 'JP':
        return (
          <>
            <rect width="32" height="32" fill="#F8F9FA" />
            <circle cx="16" cy="16" r="7.2" fill="#BC002D" />
          </>
        )
      case 'US':
        return (
          <>
            <rect width="32" height="32" fill="#FFFFFF" />
            {[0, 4.9, 9.8, 14.7, 19.6, 24.5, 29.4].map((y) => (
              <rect key={y} y={y} width="32" height="2.45" fill="#B22234" />
            ))}
            <rect width="16" height="17.2" fill="#3C3B6E" />
            {[3, 6.5, 10, 13.5].map((x) =>
              [3.2, 6.8, 10.4, 14].map((y) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="0.85" fill="#FFFFFF" />
              )),
            )}
          </>
        )
      case 'TH':
        return (
          <>
            <rect width="32" height="32" fill="#A51931" />
            <rect y="5.3" width="32" height="21.4" fill="#F4F5F8" />
            <rect y="10.6" width="32" height="10.8" fill="#2D2A4A" />
          </>
        )
      case 'MY':
        return (
          <>
            <rect width="32" height="32" fill="#FFFFFF" />
            {[0, 4.6, 9.2, 13.8, 18.4, 23, 27.6].map((y) => (
              <rect key={y} y={y} width="32" height="2.3" fill="#CC0001" />
            ))}
            <rect width="17.5" height="16.2" fill="#010066" />
            <circle cx="7.4" cy="8.2" r="4.2" fill="#FFCC00" />
            <circle cx="8.9" cy="8.2" r="3.5" fill="#010066" />
            <circle cx="12.6" cy="8.2" r="2.2" fill="#FFCC00" />
          </>
        )
      case 'AU':
        return (
          <>
            <rect width="32" height="32" fill="#012169" />
            <rect width="16.5" height="14.5" fill="#012169" />
            <path d="M0,0 L16.5,14.5 M16.5,0 L0,14.5" stroke="#FFFFFF" strokeWidth="2.6" />
            <path d="M0,0 L16.5,14.5 M16.5,0 L0,14.5" stroke="#C8102E" strokeWidth="1.2" />
            <path d="M8.25,0 V14.5 M0,7.25 H16.5" stroke="#FFFFFF" strokeWidth="4.2" />
            <path d="M8.25,0 V14.5 M0,7.25 H16.5" stroke="#C8102E" strokeWidth="2.3" />
            <circle cx="8.5" cy="22.5" r="2.2" fill="#FFFFFF" />
            <circle cx="23.5" cy="8.5" r="1.3" fill="#FFFFFF" />
            <circle cx="26.8" cy="14.5" r="1.2" fill="#FFFFFF" />
            <circle cx="20.4" cy="15.2" r="1.2" fill="#FFFFFF" />
            <circle cx="23.5" cy="23.2" r="1.4" fill="#FFFFFF" />
          </>
        )
      case 'KR':
        return (
          <>
            <rect width="32" height="32" fill="#FFFFFF" />
            <g transform="translate(16,16)">
              <circle r="6.4" fill="#CD2E3A" />
              <path
                d="M -6.4 0 A 6.4 6.4 0 0 0 6.4 0 A 3.2 3.2 0 0 0 0 0 A 3.2 3.2 0 0 1 -6.4 0 Z"
                fill="#0047A0"
              />
            </g>
            <path
              d="M5.5,8 L9.5,4 M22.5,4 L26.5,8 M5.5,24 L9.5,28 M22.5,28 L26.5,24"
              stroke="#111111"
              strokeWidth="1.6"
            />
          </>
        )
      case 'SG':
        return (
          <>
            <rect width="32" height="16" fill="#EF3340" />
            <rect y="16" width="32" height="16" fill="#FFFFFF" />
            <circle cx="9.6" cy="8.5" r="4.3" fill="#FFFFFF" />
            <circle cx="11.2" cy="8.5" r="3.6" fill="#EF3340" />
            <circle cx="13.8" cy="6.4" r="0.8" fill="#FFFFFF" />
            <circle cx="15.6" cy="7.8" r="0.8" fill="#FFFFFF" />
            <circle cx="14.9" cy="10" r="0.8" fill="#FFFFFF" />
            <circle cx="12.6" cy="10" r="0.8" fill="#FFFFFF" />
            <circle cx="12" cy="7.8" r="0.8" fill="#FFFFFF" />
          </>
        )
      case 'GB':
        return (
          <>
            <rect width="32" height="32" fill="#012169" />
            <path d="M0,0 L32,32 M32,0 L0,32" stroke="#FFFFFF" strokeWidth="5.4" />
            <path d="M0,0 L32,32 M32,0 L0,32" stroke="#C8102E" strokeWidth="2.4" />
            <path d="M16,0 V32 M0,16 H32" stroke="#FFFFFF" strokeWidth="8.5" />
            <path d="M16,0 V32 M0,16 H32" stroke="#C8102E" strokeWidth="5" />
          </>
        )
      case 'FR':
        return (
          <>
            <rect width="10.7" height="32" fill="#002395" />
            <rect x="10.7" width="10.6" height="32" fill="#FFFFFF" />
            <rect x="21.3" width="10.7" height="32" fill="#ED2939" />
          </>
        )
      case 'DE':
        return (
          <>
            <rect width="32" height="10.7" fill="#111111" />
            <rect y="10.7" width="32" height="10.6" fill="#DD0000" />
            <rect y="21.3" width="32" height="10.7" fill="#FFCE00" />
          </>
        )
      case 'IT':
        return (
          <>
            <rect width="10.7" height="32" fill="#009246" />
            <rect x="10.7" width="10.6" height="32" fill="#FFFFFF" />
            <rect x="21.3" width="10.7" height="32" fill="#CE2B37" />
          </>
        )
      case 'ES':
        return (
          <>
            <rect width="32" height="32" fill="#AA151B" />
            <rect y="8" width="32" height="16" fill="#F1BF00" />
          </>
        )
      case 'CH':
        return (
          <>
            <rect width="32" height="32" fill="#D52B1E" />
            <rect x="13" y="7" width="6" height="18" fill="#FFFFFF" />
            <rect x="7" y="13" width="18" height="6" fill="#FFFFFF" />
          </>
        )
      case 'CA':
        return (
          <>
            <rect width="8.5" height="32" fill="#D80621" />
            <rect x="8.5" width="15" height="32" fill="#FFFFFF" />
            <rect x="23.5" width="8.5" height="32" fill="#D80621" />
            <polygon
              fill="#D80621"
              points="16,9 17.6,13.2 21,12.4 19,16.2 21.4,17.8 16.9,18.6 16.6,23 15.4,23 15.1,18.6 10.6,17.8 13,16.2 11,12.4 14.4,13.2"
            />
          </>
        )
      case 'NZ':
        return (
          <>
            <rect width="32" height="32" fill="#00247D" />
            <rect width="16" height="14" fill="#00247D" />
            <path d="M0,0 L16,14 M16,0 L0,14" stroke="#FFFFFF" strokeWidth="2.4" />
            <path d="M8,0 V14 M0,7 H16" stroke="#FFFFFF" strokeWidth="4" />
            <path d="M8,0 V14 M0,7 H16" stroke="#CC142B" strokeWidth="2.2" />
            <circle cx="24" cy="10" r="1.4" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.6" />
            <circle cx="27" cy="15.5" r="1.3" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.6" />
            <circle cx="21" cy="16.5" r="1.3" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.6" />
            <circle cx="24" cy="23.5" r="1.5" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.6" />
          </>
        )
      case 'VN':
        return (
          <>
            <rect width="32" height="32" fill="#DA251D" />
            <polygon
              fill="#FFFF00"
              points="16,8 17.9,13.8 24,13.8 19,17.3 20.9,23 16,19.5 11.1,23 13,17.3 8,13.8 14.1,13.8"
            />
          </>
        )
      case 'ID':
        return (
          <>
            <rect width="32" height="16" fill="#CE1126" />
            <rect y="16" width="32" height="16" fill="#FFFFFF" />
          </>
        )
      case 'GE':
        return (
          <>
            <rect width="32" height="32" fill="#FFFFFF" />
            <rect x="13.5" y="0" width="5" height="32" fill="#DA291C" />
            <rect x="0" y="13.5" width="32" height="5" fill="#DA291C" />
            {[
              [6.8, 6.8],
              [25.2, 6.8],
              [6.8, 25.2],
              [25.2, 25.2],
            ].map(([cx, cy]) => (
              <g key={`${cx}-${cy}`} fill="#DA291C">
                <rect x={cx - 0.85} y={cy - 2.6} width="1.7" height="5.2" />
                <rect x={cx - 2.6} y={cy - 0.85} width="5.2" height="1.7" />
              </g>
            ))}
          </>
        )
      case 'IS':
        return (
          <>
            <rect width="32" height="32" fill="#02529C" />
            <rect x="9" y="0" width="6.5" height="32" fill="#FFFFFF" />
            <rect x="0" y="12.75" width="32" height="6.5" fill="#FFFFFF" />
            <rect x="10.7" y="0" width="3.1" height="32" fill="#DC1E35" />
            <rect x="0" y="14.45" width="32" height="3.1" fill="#DC1E35" />
          </>
        )
      case 'TR':
        return (
          <>
            <rect width="32" height="32" fill="#E30A17" />
            <circle cx="13.2" cy="16" r="6.4" fill="#FFFFFF" />
            <circle cx="15" cy="16" r="5.1" fill="#E30A17" />
            <polygon
              fill="#FFFFFF"
              points="21.5,13 22.4,15.3 24.8,15.3 22.9,16.8 23.6,19.1 21.5,17.7 19.4,19.1 20.1,16.8 18.2,15.3 20.6,15.3"
            />
          </>
        )
      case 'AE':
        return (
          <>
            <rect x="9" y="0" width="23" height="10.7" fill="#00732F" />
            <rect x="9" y="10.7" width="23" height="10.6" fill="#FFFFFF" />
            <rect x="9" y="21.3" width="23" height="10.7" fill="#111111" />
            <rect x="0" y="0" width="9" height="32" fill="#FF0000" />
          </>
        )
      case 'ZA':
        return (
          <>
            <rect width="32" height="16" fill="#DE3831" />
            <rect y="16" width="32" height="16" fill="#002395" />
            <path d="M0,10.5 H32 V21.5 H0 Z" fill="#FFFFFF" />
            <path d="M0,0 L16,16 L0,32 Z" fill="#FFB612" />
            <path d="M0,3.5 L12.5,16 L0,28.5 Z" fill="#111111" />
            <path d="M0,0 L15,15 H32 V17 H15 L0,32 L0,28 L12,16 L0,4 Z" fill="#007A4D" />
          </>
        )
      case 'BR':
        return (
          <>
            <rect width="32" height="32" fill="#009C3B" />
            <polygon points="16,4.5 28.5,16 16,27.5 3.5,16" fill="#FFDF00" />
            <circle cx="16" cy="16" r="6" fill="#002776" />
            <path d="M10.4,15 Q16,12.8 21.6,17.2" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
          </>
        )
      case 'AR':
        return (
          <>
            <rect width="32" height="10.7" fill="#75AADB" />
            <rect y="10.7" width="32" height="10.6" fill="#FFFFFF" />
            <rect y="21.3" width="32" height="10.7" fill="#75AADB" />
            <circle cx="16" cy="16" r="2.8" fill="#F6B40E" />
          </>
        )
      default:
        return (
          <>
            <rect width="32" height="32" fill="#27272A" />
            <text
              x="16"
              y="19.5"
              textAnchor="middle"
              fill="#E4E4E7"
              fontSize="10.5"
              fontWeight="600"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {code.slice(0, 2) || '··'}
            </text>
          </>
        )
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-label={title ?? code}
      role="img"
    >
      {title && <title>{title}</title>}
      <defs>
        <clipPath id={clipId}>
          <circle cx="16" cy="16" r="15.4" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>{renderArtwork()}</g>
      <circle
        cx="16"
        cy="16"
        r="15.2"
        fill="none"
        stroke="rgba(255, 255, 255, 0.14)"
        strokeWidth="1"
      />
    </svg>
  )
}
