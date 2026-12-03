'use client'

import { useEffect, useState } from 'react'
import { TOKEN_KEY } from '@/lib/api'

/** Espelho client-side de ContaMeta (o tipo do servidor vive em lib/ia/cerebro.ts). */
export interface ContaCerebro {
  slug: string
  nome: string
  segmento?: string
  plano?: string
  accent?: string
  iaNome?: string
  iaTom?: string
}

interface Estado {
  contas: ContaCerebro[]
  /** false quando o vault do cérebro não está acessível neste ambiente. */
  disponivel: boolean
  carregando: boolean
}

/**
 * Saudação do chat de gestão com a persona do cérebro (ia_nome), para a tela não
 * dizer "assistente do SmartFood" enquanto a IA responde como "Sam".
 */
export function saudacaoAdmin(conta?: ContaCerebro | null): string {
  const quem = conta?.iaNome
    ? `Sou ${conta.iaNome}, a IA de gestão${conta.nome ? ` de ${conta.nome}` : ''}.`
    : `Sou a IA de gestão${conta?.nome ? ` de ${conta.nome}` : ' do SmartFood'}.`
  return `Olá. ${quem}

Consulto ao vivo o cardápio, as mesas, a fila da cozinha, as vendas de hoje e o histórico de vendas (semanas e meses, com comparações). Também analiso o cardápio, escrevo descrições e sugiro promoções só com o que existe.

Escolha uma sugestão ao lado ou escreva sua pergunta.`
}

/** Lê as contas que têm cérebro no vault. Uma chamada por montagem, sem cache global. */
export function useContasCerebro(): Estado {
  const [estado, setEstado] = useState<Estado>({ contas: [], disponivel: false, carregando: true })

  useEffect(() => {
    let vivo = true
    fetch('/api/ia/contas', { headers: { Authorization: `Token ${localStorage.getItem(TOKEN_KEY) || ''}` } })
      .then(r => r.json())
      .then((d: { disponivel?: boolean; contas?: ContaCerebro[] }) => {
        if (!vivo) return
        setEstado({
          contas: d.contas ?? [],
          disponivel: Boolean(d.disponivel),
          carregando: false,
        })
      })
      .catch(() => {
        if (vivo) setEstado({ contas: [], disponivel: false, carregando: false })
      })
    return () => { vivo = false }
  }, [])

  return estado
}
