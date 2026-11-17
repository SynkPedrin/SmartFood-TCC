'use client'

import { useLayoutEffect, useEffect } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

if (typeof window !== 'undefined') gsap.registerPlugin(ScrollTrigger)

export { gsap, ScrollTrigger }

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export function semMovimento(): boolean {
  return typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Roda animações GSAP num escopo e desfaz tudo ao desmontar (navegação
 * client-side não deixa ScrollTrigger órfão). Sem movimento, não roda nada:
 * o conteúdo já está visível no estado final.
 */
export function useGsap(fn: () => void | (() => void), escopo: React.RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useIsoLayoutEffect(() => {
    if (semMovimento() || !escopo.current) return
    let limpar: void | (() => void)
    const ctx = gsap.context(() => {
      limpar = fn()
    }, escopo)
    return () => {
      if (typeof limpar === 'function') limpar()
      ctx.revert()
    }
  }, deps)
}

/**
 * Revelações declarativas para a página inteira:
 * - data-reveal="words": palavras sobem de dentro de uma máscara;
 * - data-reveal="fade":  surge subindo;
 * - data-reveal="mask":  recorte abre de baixo para cima;
 * - data-reveal="rule":  divisória se desenha da esquerda.
 * `data-reveal-delay` atrasa (em segundos).
 */
export function useRevelacoes(escopo: React.RefObject<HTMLElement | null>) {
  useGsap(() => {
    document.documentElement.classList.add('motion-pronto')
    const alvos = gsap.utils.toArray<HTMLElement>('[data-reveal]')
    alvos.forEach((el) => {
      const tipo = el.dataset.reveal
      const delay = Number(el.dataset.revealDelay || 0)
      const st = { trigger: el, start: 'top 88%', once: true }
      if (tipo === 'words') {
        gsap.fromTo(el.querySelectorAll('.w > span'), { y: 0, yPercent: 108 }, { y: 0, yPercent: 0, duration: 1.15, ease: 'expo.out', stagger: 0.06, delay, scrollTrigger: st })
      } else if (tipo === 'fade') {
        gsap.fromTo(el, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', delay, scrollTrigger: st })
      } else if (tipo === 'mask') {
        gsap.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'power4.inOut', delay, scrollTrigger: st })
      } else if (tipo === 'rule') {
        gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'power3.inOut', delay, scrollTrigger: st })
      }
    })
  }, escopo)
}
