'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { SFMark } from '@/components/marca/SFMark'
import { gsap, useGsap } from './movimento'

const MEGA = 'SmartFood'

export function Hero() {
  const raiz = useRef<HTMLElement>(null)

  useGsap(() => {
    const q = gsap.utils.selector(raiz)
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' }, delay: 0.1 })
    tl.fromTo(q('[data-char]'), { y: 0, yPercent: 115 }, { y: 0, yPercent: 0, duration: 1.5, stagger: 0.045 }, 0.15)
      .fromTo(q('[data-linha] .w > span'), { y: 0, yPercent: 110 }, { y: 0, yPercent: 0, duration: 1.3, stagger: 0.07 }, 0.6)
      .fromTo(q('[data-fade]'), { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.08 }, 1.0)
      .fromTo(q('[data-regua]'), { scaleX: 0, y: 0 }, { scaleX: 1, duration: 1.6, ease: 'power3.inOut' }, 0.9)
      .fromTo(q('[data-marca]'), { opacity: 0, scale: 0.86, rotate: -8, filter: 'blur(18px)' }, { opacity: 1, scale: 1, rotate: 0, filter: 'blur(0px)', duration: 2.2 }, 0)

    // Flutuação contínua e parallax do ponteiro na marca
    gsap.to(q('[data-flutua]'), { y: -16, rotate: 1.5, duration: 5.5, ease: 'sine.inOut', yoyo: true, repeat: -1 })
    const alvo = q('[data-parallax]')[0]
    const mx = gsap.quickTo(alvo, 'x', { duration: 1.4, ease: 'power3.out' })
    const my = gsap.quickTo(alvo, 'y', { duration: 1.4, ease: 'power3.out' })
    const mover = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      mx((e.clientX / window.innerWidth - 0.5) * 40)
      my((e.clientY / window.innerHeight - 0.5) * 30)
    }
    window.addEventListener('pointermove', mover, { passive: true })

    // Saída no scroll: o título sobe mais devagar, a marca gira e se afasta
    const saida = { trigger: raiz.current, start: 'top top', end: 'bottom top', scrub: true }
    gsap.to(q('[data-titulo]'), { yPercent: -16, ease: 'none', scrollTrigger: saida })
    gsap.to(q('[data-saida]'), { yPercent: 26, rotate: 10, scale: 0.88, opacity: 0.2, ease: 'none', scrollTrigger: saida })

    return () => window.removeEventListener('pointermove', mover)
  }, raiz)

  return (
    <section ref={raiz} className="lp-hero" id="topo" aria-labelledby="lp-titulo">
      <div className="lp-hero-marca" aria-hidden data-saida>
        <div data-parallax>
          <div data-flutua>
            <div data-marca>
              <SFMark size="100%" desenhar />
            </div>
          </div>
        </div>
      </div>

      <div className="lp-container lp-hero-dentro">
        <div className="lp-hero-topo">
          <p className="rotulo" data-fade>Gestão para restaurantes</p>
          <p className="lp-hero-freq" data-fade>
            <span className="lp-barras" aria-hidden><i /><i /><i /><i /></span>
            Mesa · Cozinha · Gestão · IA
          </p>
        </div>

        <h1 id="lp-titulo" className="lp-hero-titulo" data-titulo>
          <span className="sr-only">SmartFood: do pedido à entrega, em tempo real.</span>
          <span className="lp-mega" aria-hidden>
            {MEGA.split('').map((c, i) => (
              <span key={i} className="lp-char-mascara">
                <span data-char className="lp-char">{c}</span>
              </span>
            ))}
          </span>
          <span className="lp-hero-l2" data-linha aria-hidden>
            <span className="w"><span className="t-thin">Do</span></span>{' '}
            <span className="w"><span className="t-thin">pedido</span></span>{' '}
            <span className="w"><span className="t-serif">à entrega,</span></span>
          </span>
          <span className="lp-hero-l3" data-linha aria-hidden>
            <span className="w"><span>em</span></span>{' '}
            <span className="w"><span>tempo</span></span>{' '}
            <span className="w"><span>real<i className="lp-ponto">.</i></span></span>
          </span>
        </h1>

        <div className="lp-hero-base">
          <span className="lp-hero-regua" data-regua aria-hidden />
          <p className="lp-hero-texto" data-fade>
            Cardápio digital na mesa, cozinha ao vivo e uma gestão que conversa com você, com uma IA que conhece os
            dados da casa.
          </p>
          <div className="lp-hero-ctas" data-fade>
            <Link href="/totem" className="btn-pilula">
              Fazer um pedido <span className="seta"><ArrowRight size={18} /></span>
            </Link>
            <a href="#fluxo" className="btn-pilula contorno">
              Ver como funciona <span className="seta"><ArrowDown size={18} /></span>
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
