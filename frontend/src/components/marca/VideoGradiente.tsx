'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * O gradiente animado da marca (offwhite → violeta → menta), em vídeo.
 *
 * - Começa pelo pôster (primeiro quadro), então nunca há tela vazia.
 * - Só toca enquanto está visível: fora da tela pausa e não gasta CPU.
 * - Com "reduzir movimento" fica no pôster, parado.
 * - `variante` espelha ou gira o quadro para o mesmo vídeo não parecer repetido.
 */
export function VideoGradiente({
  className,
  variante,
  velocidade = 1,
  style,
}: {
  className?: string
  variante?: 'espelhado' | 'girado'
  velocidade?: number
  style?: React.CSSProperties
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [movimento, setMovimento] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const atualizar = () => setMovimento(!mq.matches)
    atualizar()
    mq.addEventListener('change', atualizar)
    return () => mq.removeEventListener('change', atualizar)
  }, [])

  useEffect(() => {
    const v = ref.current
    if (!v || !movimento) return
    v.playbackRate = velocidade
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {})
        else v.pause()
      },
      { threshold: 0.01 },
    )
    io.observe(v)
    return () => io.disconnect()
  }, [movimento, velocidade])

  return (
    <div className={['video-gradiente', variante, className].filter(Boolean).join(' ')} style={style} aria-hidden>
      {movimento && (
        <video ref={ref} src="/video/gradiente.mp4" poster="/video/gradiente.jpg" muted loop playsInline preload="auto" disablePictureInPicture />
      )}
    </div>
  )
}
