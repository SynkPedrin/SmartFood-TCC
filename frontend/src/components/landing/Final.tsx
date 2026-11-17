'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { daEquipe } from '@/lib/site'
import { ArrowRight } from 'lucide-react'
import { SFMark } from '@/components/marca/SFMark'
import { Palavras } from './Palavras'
import { gsap, useGsap } from './movimento'

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1').replace(/\/$/, '')

/** Fecho: a folha escura termina e o gradiente vivo reaparece por baixo. */
export function ChamadaFinal() {
  const raiz = useRef<HTMLElement>(null)
  useGsap(() => {
    const q = gsap.utils.selector(raiz)
    gsap.fromTo(q('[data-gigante]'), { yPercent: 30, opacity: 0 }, {
      yPercent: 0, opacity: 1, ease: 'none',
      scrollTrigger: { trigger: raiz.current, start: 'top 90%', end: 'top 30%', scrub: true },
    })
  }, raiz)

  return (
    <section ref={raiz} className="lp-final" aria-labelledby="lp-final">
      <div className="lp-container lp-final-dentro">
        <span className="rotulo">Pronto para servir</span>
        <h2 id="lp-final" className="lp-final-titulo" data-gigante>
          Bom <span className="t-serif">apetite</span>
          <i className="lp-ponto">.</i>
        </h2>
        <div className="lp-final-base">
          <p className="lp-final-texto" data-reveal="words">
            <Palavras texto="Escolha por onde começar: a mesa do cliente ou o painel da equipe." />
          </p>
          <div className="lp-hero-ctas">
            <Link href="/totem" className="btn-pilula">
              Fazer um pedido <span className="seta"><ArrowRight size={18} /></span>
            </Link>
            <Link href={daEquipe("/entrar")} className="btn-pilula contorno">
              Entrar na gestão <span className="seta"><ArrowRight size={18} /></span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export function Rodape() {
  return (
    <footer className="lp-rodape">
      <div className="lp-container">
        <div className="lp-rodape-topo">
          <div className="lp-rodape-marca">
            <SFMark size={44} cor="#fff" />
            <p>Gestão para restaurantes: mesa, cozinha, gestão e IA no mesmo fluxo.</p>
          </div>
          <nav className="lp-rodape-cols" aria-label="Rodapé">
            <div>
              <span>Sistema</span>
              <Link href="/totem">Cardápio da mesa</Link>
              <Link href={daEquipe("/cozinha")}>Cozinha</Link>
              <Link href={daEquipe("/entrar")}>Gestão</Link>
            </div>
            <div>
              <span>Página</span>
              <a href="#produto">Produto</a>
              <a href="#fluxo">Como funciona</a>
              <a href="#ia">IA</a>
              <a href="#tecnologia">Tecnologia</a>
            </div>
            <div>
              <span>Documentação</span>
              <a href={`${API}/docs/`} target="_blank" rel="noreferrer">API · Swagger</a>
              <a href={`${API}/redoc/`} target="_blank" rel="noreferrer">API · ReDoc</a>
            </div>
          </nav>
        </div>
        <div className="lp-rodape-base">
          <span>SmartFood · Trabalho de Conclusão de Curso</span>
          <span>UniSalesiano · 2026</span>
        </div>
        <p className="lp-rodape-gigante" aria-hidden>SmartFood</p>
      </div>
    </footer>
  )
}
