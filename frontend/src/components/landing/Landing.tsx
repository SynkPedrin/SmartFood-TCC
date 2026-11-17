'use client'

import { useRef } from 'react'
import { VideoGradiente } from '@/components/marca/VideoGradiente'
import { Cabecalho } from './Cabecalho'
import { Hero } from './Hero'
import { Ambientes, Fluxo, Inteligencia, Manifesto, Numeros, Tecnologia, Vitrine } from './Secoes'
import { ChamadaFinal, Rodape } from './Final'
import { gsap, useGsap, useRevelacoes } from './movimento'

/**
 * Landing page do SmartFood. O gradiente vivo fica fixo ao fundo: aparece no
 * hero, some sob a folha escura das seções e reaparece no fecho.
 */
export function Landing() {
  const raiz = useRef<HTMLDivElement>(null)
  const folha = useRef<HTMLDivElement>(null)
  useRevelacoes(raiz)

  // A folha sobe recolhida nas laterais e se abre até a largura total.
  useGsap(() => {
    const el = folha.current
    if (!el) return
    const r = getComputedStyle(el).borderTopLeftRadius
    gsap.fromTo(el, { clipPath: `inset(0% 3.5% 0% 3.5% round ${r} ${r} 0px 0px)` }, {
      clipPath: `inset(0% 0% 0% 0% round ${r} ${r} 0px 0px)`, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'top 15%', scrub: true },
    })
  }, folha)

  return (
    <div ref={raiz} className="lp">
      <div className="lp-fundo" aria-hidden>
        <VideoGradiente />
      </div>
      <a href="#produto" className="lp-pular">Pular para o conteúdo</a>
      <Cabecalho />
      <main>
        <Hero />
        <div ref={folha} className="lp-folha">
          <Manifesto />
          <Vitrine />
          <Fluxo />
          <Ambientes />
          <Inteligencia />
          <Numeros />
          <Tecnologia />
        </div>
        <ChamadaFinal />
      </main>
      <Rodape />
    </div>
  )
}
