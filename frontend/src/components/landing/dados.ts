'use client'

import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { fotoCardapio } from '@/lib/cardapio'
import manifest from '../../../public/images/menu/manifest.json'
import type { Categoria, Mesa, PaginatedResponse, Produto } from '@/types'

export interface Prato {
  nome: string
  foto: string
  preco?: number
  categoria?: string
}

/** Fotos do cardápio oficial, para a vitrine funcionar mesmo sem API no ar. */
const reserva: Prato[] = Object.values(manifest as Record<string, { name: string; category: string; image: string | null }>)
  .filter((p) => p.image)
  .map((p) => ({ nome: p.name, foto: p.image as string, categoria: p.category }))

/**
 * Dados públicos da casa para a landing: pratos com foto e preço reais,
 * e contagens do cardápio e do salão. Sem API, cai para as fotos locais.
 */
export function useVitrine() {
  return useQuery({
    queryKey: ['landing-vitrine'],
    queryFn: async () => {
      const [produtos, categorias, mesas] = await Promise.all([
        api.get<PaginatedResponse<Produto>>('/produtos/', { params: { page_size: 200 } }).then((r) => r.data.results),
        api.get<PaginatedResponse<Categoria>>('/categorias/', { params: { page_size: 200 } }).then((r) => r.data.results),
        api.get<PaginatedResponse<Mesa>>('/mesas/', { params: { page_size: 200 } }).then((r) => r.data.results),
      ])
      const pratos: Prato[] = produtos
        .filter((p) => p.disponivel !== false)
        .map((p) => ({ nome: p.nome, foto: fotoCardapio(p) ?? '', preco: Number(p.preco), categoria: p.categoria_detalhe?.nome }))
        .filter((p) => p.foto)
      return { pratos, produtos: produtos.length, categorias: categorias.length, mesas: mesas.length, aoVivo: true }
    },
    retry: false,
    staleTime: 60_000,
    placeholderData: { pratos: reserva, produtos: reserva.length, categorias: 6, mesas: 8, aoVivo: false },
  })
}

export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
