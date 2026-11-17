'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { daEquipe } from '@/lib/site'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { SFMark } from '@/components/marca/SFMark'

const links = [
  { href: '#produto', n: '01', nome: 'Produto' },
  { href: '#fluxo', n: '02', nome: 'Como funciona' },
  { href: '#ia', n: '03', nome: 'IA' },
  { href: '#tecnologia', n: '04', nome: 'Tecnologia' },
]

/**
 * Cabeçalho fixo: transparente sobre o hero, vidro escuro depois dele.
 * Some ao rolar para baixo e volta ao rolar para cima.
 */
export function Cabecalho() {
  const [rolou, setRolou] = useState(false)
  const [oculto, setOculto] = useState(false)
  const [aberto, setAberto] = useState(false)

  useEffect(() => {
    let ultimo = window.scrollY
    const aoRolar = () => {
      const y = window.scrollY
      setRolou(y > window.innerHeight * 0.7)
      setOculto(y > ultimo && y > 240)
      ultimo = y
    }
    aoRolar()
    window.addEventListener('scroll', aoRolar, { passive: true })
    return () => window.removeEventListener('scroll', aoRolar)
  }, [])

  return (
    <header className="lp-cab" data-rolou={rolou} data-oculto={oculto && !aberto} data-aberto={aberto}>
      <div className="lp-cab-barra">
        <Link href="/" className="lp-cab-marca" aria-label="SmartFood, início">
          <SFMark size={30} />
          <span>SmartFood</span>
        </Link>

        <nav className="lp-cab-nav" aria-label="Seções">
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => setAberto(false)}>
                  <small>{l.n}</small>
                  <span className="lp-rola" data-texto={l.nome}><span>{l.nome}</span></span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="lp-cab-acoes">
          <Link href={daEquipe("/entrar")} className="lp-cab-entrar">Entrar</Link>
          <Link href="/totem" className="lp-cab-cta">
            Fazer pedido <ArrowUpRight size={15} />
          </Link>
          <button type="button" className="lp-cab-menu" aria-label={aberto ? 'Fechar menu' : 'Abrir menu'} aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
            {aberto ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  )
}
