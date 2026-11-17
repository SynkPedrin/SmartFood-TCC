import { useId } from 'react'

/**
 * Monograma SF em vetor, traçado a partir do logo oficial (monolinha, cantos
 * vivos no F, curvas no S). Nítido em qualquer tamanho e em qualquer cor.
 *
 * - `cor`: cor do traço (padrão: currentColor).
 * - `gradiente`: pinta com o gradiente violeta → menta da identidade.
 * - `desenhar`: o traço se desenha ao montar (CSS; respeita reduzir movimento).
 */
export function SFMark({
  size = 40,
  cor = 'currentColor',
  gradiente = false,
  desenhar = false,
  className,
  style,
  titulo,
}: {
  size?: number | string
  cor?: string
  gradiente?: boolean
  desenhar?: boolean
  className?: string
  style?: React.CSSProperties
  titulo?: string
}) {
  const id = useId().replace(/:/g, '')
  const stroke = gradiente ? `url(#sf-g-${id})` : cor
  const largura = typeof size === 'number' ? size : undefined
  return (
    <svg
      viewBox="10 10 850 494"
      width={largura}
      height={largura ? Math.round((largura * 494) / 850) : undefined}
      className={['sf-mark', desenhar && 'sf-mark-desenha', className].filter(Boolean).join(' ')}
      style={typeof size === 'string' ? { width: size, height: 'auto', ...style } : style}
      role={titulo ? 'img' : undefined}
      aria-hidden={titulo ? undefined : true}
      aria-label={titulo}
      fill="none"
    >
      {gradiente && (
        <defs>
          <linearGradient id={`sf-g-${id}`} x1="0" y1="0" x2="850" y2="494" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#7b2eff" />
            <stop offset=".55" stopColor="#5a5cff" />
            <stop offset="1" stopColor="#00e0b8" />
          </linearGradient>
        </defs>
      )}
      <g stroke={stroke} strokeWidth="46" strokeLinejoin="miter" strokeLinecap="butt">
        <path pathLength={1} d="M285 330 H240 A145 145 0 0 1 240 41 H828 V142 H538 V277 H737 V370 H538 V494" />
        <path pathLength={1} d="M237 183 H275 A144 144 0 0 1 275 471 H18" />
      </g>
    </svg>
  )
}
