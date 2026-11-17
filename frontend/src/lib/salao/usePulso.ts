'use client'

import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { Mesa, PaginatedResponse, Pedido } from '@/types'

export interface Pulso {
  mesasOcupadas: number
  mesasTotal: number
  naCozinha: number
  prontos: number
}

/**
 * Pulso da casa em números reais, só com leituras públicas (mesas e a fila
 * aberta da cozinha). Usado nas telas de entrada para mostrar que o sistema
 * está vivo. Sem API no ar, devolve `undefined` e a tela simplesmente omite.
 */
export function usePulso() {
  return useQuery({
    queryKey: ['pulso-da-casa'],
    queryFn: async (): Promise<Pulso> => {
      const [mesas, pedidos] = await Promise.all([
        api.get<PaginatedResponse<Mesa>>('/mesas/', { params: { page_size: 200 } }).then((r) => r.data.results),
        api.get<PaginatedResponse<Pedido>>('/pedidos/', { params: { aberto: true, page_size: 200 } }).then((r) => r.data.results),
      ])
      return {
        mesasOcupadas: mesas.filter((m) => m.status === 'ocupada').length,
        mesasTotal: mesas.length,
        naCozinha: pedidos.filter((p) => p.status === 'recebido' || p.status === 'preparando').length,
        prontos: pedidos.filter((p) => p.status === 'pronto').length,
      }
    },
    refetchInterval: 15_000,
    retry: false,
  })
}
