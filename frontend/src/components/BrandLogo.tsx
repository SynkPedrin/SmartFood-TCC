'use client'

import { useBrand } from '@/lib/brand/BrandContext'
import { SFMark } from '@/components/marca/SFMark'

interface BrandLogoProps {
  /** Lado do quadro (px). */
  size?: number
  /** Raio da borda (usado só para logo custom). */
  radius?: number
  /** Desenha o monograma em branco (sobre fundos escuros). */
  onDark?: boolean
  style?: React.CSSProperties
}

/**
 * Marca da conta (white-label). Logo enviado em Personalização, se houver;
 * senão o monograma SF vetorial. Fonte única para todas as telas.
 */
export function BrandLogo({ size = 40, radius = 12, onDark = false, style }: BrandLogoProps) {
  const { brand } = useBrand()
  const custom = brand.logo

  return (
    <div
      style={{
        width: size, height: size, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        overflow: 'hidden',
        borderRadius: custom ? radius : 0,
        color: onDark ? '#fff' : 'var(--ink)',
        ...style,
      }}
    >
      {custom ? (
        <img src={custom} alt={brand.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      ) : (
        <SFMark size={Math.round(size * 0.82)} titulo={brand.name} />
      )}
    </div>
  )
}
