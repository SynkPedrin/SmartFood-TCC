'use client'

import { useEffect, useRef, useState } from 'react'
import { api, TOKEN_KEY } from '@/lib/api'

/**
 * Assina o WebSocket da cozinha e chama `aoMudar` quando a fila muda.
 *
 * O socket só avisa: quem busca a fila é a própria tela, pela API. Se a conexão
 * cair, ou se o servidor estiver sem Channels, `conectado` volta false e a tela
 * segue com a busca periódica, que continua sendo a rede de segurança.
 */
export function useFilaAoVivo(aoMudar: () => void): { conectado: boolean } {
  const [conectado, setConectado] = useState(false)
  // Guarda o callback numa ref para não reconectar a cada render da página.
  const callback = useRef(aoMudar)
  useEffect(() => { callback.current = aoMudar }, [aoMudar])

  useEffect(() => {
    // Monitor da cozinha sem login: usa o canal público do salão, que avisa
    // pedido novo e mudança de status (só id e status, sem itens).
    const semLogin = !localStorage.getItem(TOKEN_KEY)

    let socket: WebSocket | null = null
    let tentativa = 0
    let reconectar: ReturnType<typeof setTimeout> | undefined
    let encerrado = false

    // API serverless (Vercel) não tem WebSocket: NEXT_PUBLIC_WS_URL=off desliga o
    // canal e as telas seguem pela consulta periódica, sem reconexões inúteis.
    if (process.env.NEXT_PUBLIC_WS_URL === 'off') return
    const base = process.env.NEXT_PUBLIC_WS_URL
      || (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1')
        .replace(/^http/, 'ws')
        .replace(/\/api\/v1\/?$/, '')

    async function conectar() {
      if (encerrado) return
      if (semLogin) {
        socket = new WebSocket(`${base}/ws/salao/`)
      } else {
        let ticket: string
        try { ticket = (await api.post('/auth/ws-ticket/')).data.ticket } catch {
          if (!encerrado) reconectar = setTimeout(conectar, Math.min(30000, 1000*2**tentativa++))
          return
        }
        if (encerrado) return
        socket = new WebSocket(`${base}/ws/cozinha/?ticket=${encodeURIComponent(ticket)}`)
      }

      socket.onopen = () => { tentativa = 0; setConectado(true) }

      socket.onmessage = evento => {
        try {
          const dado = JSON.parse(evento.data)
          if (dado.tipo === 'fila' || dado.tipo === 'pedido') callback.current()
        } catch {
          /* frame que não é JSON não interessa aqui */
        }
      }

      socket.onclose = () => {
        setConectado(false)
        if (encerrado) return
        // Espera crescente até 30s: cozinha com servidor fora não fica
        // martelando a rede.
        const espera = Math.min(30_000, 1_000 * 2 ** tentativa++)
        reconectar = setTimeout(conectar, espera)
      }

      socket.onerror = () => socket?.close()
    }

    conectar()

    return () => {
      encerrado = true
      clearTimeout(reconectar)
      socket?.close()
    }
  }, [])

  return { conectado }
}
