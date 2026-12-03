'use client'

import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'

/** Quais consultas cada aviso do salão deixa velhas. */
const AFETADAS: Record<string, string[][]> = {
  mesa: [['mesas'], ['mesa-pedidos'], ['diagnostico']],
  pedido: [['pedidos'], ['mesas'], ['mesa-pedidos'], ['indicadores'], ['acompanhamento'], ['diagnostico']],
  cardapio: [['produtos'], ['categorias'], ['diagnostico']],
}

/**
 * Mantém todas as telas abertas sincronizadas: totem, cozinha e administração.
 *
 * Assina o WebSocket público do salão e, a cada aviso (mesa ocupada, pedido
 * novo, cardápio alterado), invalida as consultas afetadas; o TanStack Query
 * busca de novo só o que está na tela. O socket só avisa, a API continua sendo
 * a fonte dos dados. Sem conexão, as telas seguem com a busca periódica.
 */
/** De quanto em quanto tempo as telas perguntam se algo mudou (sem WebSocket). */
const PULSO_MS = 2_500

/**
 * Sem WebSocket: pergunta à API a "versão" de mesas, pedidos e cardápio e
 * invalida só o que mudou. Cada consulta custa uma resposta de ~100 bytes; os
 * dados de verdade só são buscados quando há mudança. Para com a aba oculta.
 */
function acompanharPulso(qc: ReturnType<typeof useQueryClient>) {
  const url = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1').replace(/\/$/, '')}/salao/pulso/`
  let anterior: Record<string, string> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let encerrado = false
  let emCurso: AbortController | null = null

  async function checar() {
    if (encerrado) return
    if (document.visibilityState === 'visible') {
      const ctrl = new AbortController()
      emCurso = ctrl
      try {
        const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal })
        if (res.ok) {
          const atual = (await res.json()) as Record<string, string>
          if (anterior)
            for (const tipo of Object.keys(AFETADAS))
              if (atual[tipo] !== anterior[tipo])
                for (const queryKey of AFETADAS[tipo]) qc.invalidateQueries({ queryKey })
          anterior = atual
        }
      } catch {
        /* rede oscilou: a próxima volta tenta de novo, e a consulta periódica segue valendo */
      }
      // Abortada por uma conferência mais nova (aba voltou): ela agenda a próxima volta.
      if (ctrl.signal.aborted) return
    }
    if (!encerrado) timer = setTimeout(checar, PULSO_MS)
  }

  // Aba que volta a ficar visível pode ter perdido mudanças: confere na hora.
  const aoVoltar = () => {
    if (document.visibilityState !== 'visible') return
    clearTimeout(timer)
    emCurso?.abort()
    checar()
  }
  document.addEventListener('visibilitychange', aoVoltar)
  checar()
  return () => {
    encerrado = true
    clearTimeout(timer)
    emCurso?.abort()
    document.removeEventListener('visibilitychange', aoVoltar)
  }
}

export function SalaoAoVivo() {
  const qc = useQueryClient()

  useEffect(() => {
    let socket: WebSocket | null = null
    let tentativa = 0
    let reconectar: ReturnType<typeof setTimeout> | undefined
    let encerrado = false

    // API serverless (Vercel) não tem WebSocket: NEXT_PUBLIC_WS_URL=off troca o
    // canal pelo pulso, uma consulta mínima que diz o que mudou desde a última vez.
    if (process.env.NEXT_PUBLIC_WS_URL === 'off') return acompanharPulso(qc)
    const base = process.env.NEXT_PUBLIC_WS_URL
      || (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1')
        .replace(/^http/, 'ws')
        .replace(/\/api\/v1\/?$/, '')

    const invalidar = (tipos: string[]) => {
      for (const tipo of tipos)
        for (const queryKey of AFETADAS[tipo] ?? []) qc.invalidateQueries({ queryKey })
    }

    function conectar() {
      if (encerrado) return
      socket = new WebSocket(`${base}/ws/salao/`)
      socket.onopen = () => {
        // Reconectou: o que mudou enquanto a conexão esteve fora não chegou por aviso.
        if (tentativa > 0) invalidar(Object.keys(AFETADAS))
        tentativa = 0
      }
      socket.onmessage = (evento) => {
        try {
          const dado = JSON.parse(evento.data)
          if (dado.tipo in AFETADAS) invalidar([dado.tipo])
        } catch {
          /* frame que não é JSON não interessa aqui */
        }
      }
      socket.onclose = () => {
        if (encerrado) return
        tentativa++
        reconectar = setTimeout(conectar, Math.min(30_000, 1_000 * 2 ** tentativa))
      }
      socket.onerror = () => socket?.close()
    }

    // Aba que volta a ficar visível pode ter perdido avisos (celular em repouso).
    const aoVoltar = () => { if (document.visibilityState === 'visible') invalidar(Object.keys(AFETADAS)) }
    document.addEventListener('visibilitychange', aoVoltar)
    conectar()

    return () => {
      encerrado = true
      clearTimeout(reconectar)
      document.removeEventListener('visibilitychange', aoVoltar)
      socket?.close()
    }
  }, [qc])

  return null
}
