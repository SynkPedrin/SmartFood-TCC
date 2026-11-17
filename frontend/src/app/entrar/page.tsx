'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { AcessoEquipe } from '@/components/acesso/AcessoEquipe'

/** Só aceita voltar para rotas internas da equipe (evita redirecionamento aberto). */
function destinoSeguro(candidato: string | null): string {
  const d = candidato || '/admin'
  return /^\/(admin|cozinha|produtos|categorias|mesas)(\/|$)/.test(d) && !d.includes('\\') && !d.startsWith('//') ? d : '/admin'
}

function Entrar() {
  const params = useSearchParams()
  return <AcessoEquipe destino={destinoSeguro(params.get('destino'))} />
}

export default function EntrarPage() {
  return (
    <Suspense fallback={null}>
      <Entrar />
    </Suspense>
  )
}
