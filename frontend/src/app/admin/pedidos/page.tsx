'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Banknote, ClipboardList, Receipt, Users,
  CheckCircle2, Clock, XCircle, ChefHat, Bell, WifiOff, Search, Inbox,
} from 'lucide-react'
import { indicadoresApi, pedidosApi } from '@/lib/api'
import type { Indicadores } from '@/lib/ia/context'
import type { PaginatedResponse, Pedido, PedidoStatus } from '@/types'

const STATUS_CFG: Record<PedidoStatus, { label: string; badgeCls: string; icon: React.ReactNode }> = {
  recebido:   { label: 'Recebido',   badgeCls: 'badge-warn',   icon: <Bell size={12} /> },
  preparando: { label: 'Em preparo', badgeCls: 'badge-purple', icon: <ChefHat size={12} /> },
  pronto:     { label: 'Pronto',     badgeCls: 'badge-teal',   icon: <Clock size={12} /> },
  entregue:   { label: 'Entregue',   badgeCls: 'badge-ok',     icon: <CheckCircle2 size={12} /> },
  cancelado:  { label: 'Cancelado',  badgeCls: 'badge-err',    icon: <XCircle size={12} /> },
}

type Filtro = 'todos' | PedidoStatus

const FILTROS: { key: Filtro; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'recebido', label: 'Recebidos' },
  { key: 'preparando', label: 'Em preparo' },
  { key: 'pronto', label: 'Prontos' },
  { key: 'entregue', label: 'Entregues' },
  { key: 'cancelado', label: 'Cancelados' },
]

const brl = (v: number | string) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function quando(iso: string): { hora: string; dia: string } {
  const d = new Date(iso)
  const hoje = new Date()
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1)
  const mesmoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  return {
    hora: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    dia: mesmoDia(d, hoje) ? 'Hoje' : mesmoDia(d, ontem) ? 'Ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }),
  }
}

export default function PedidosPage() {
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [busca, setBusca] = useState('')

  const { data, isLoading, isError } = useQuery<PaginatedResponse<Pedido>>({
    queryKey: ['pedidos', 'todos'],
    queryFn: () => pedidosApi.listar(),
    refetchInterval: 15_000,
  })
  const pedidos = useMemo(() => data?.results ?? [], [data])

  const indicadores = useQuery<Indicadores>({ queryKey: ['indicadores'], queryFn: indicadoresApi.obter, refetchInterval: 15000 })
  const ind = indicadores.data

  const contagem = useMemo(() => {
    const c: Record<string, number> = { todos: pedidos.length }
    for (const p of pedidos) c[p.status] = (c[p.status] ?? 0) + 1
    return c
  }, [pedidos])

  const termo = busca.trim().toLowerCase()
  const filtrados = pedidos.filter((p) => {
    if (filtro !== 'todos' && p.status !== filtro) return false
    if (!termo) return true
    const mesa = termo.replace(/^mesa\s*/, '')
    return (
      String(p.id) === termo.replace('#', '') ||
      String(p.mesa_numero) === mesa ||
      p.itens.some((i) => i.produto_nome.toLowerCase().includes(termo))
    )
  })

  const cartoes = [
    { icon: Banknote, label: 'Receita hoje', value: ind ? brl(ind.receita) : '—' },
    { icon: ClipboardList, label: 'Pedidos hoje', value: ind ? String(ind.pedidos_hoje) : '—' },
    { icon: Receipt, label: 'Ticket médio', value: ind ? brl(ind.ticket_medio) : '—' },
    { icon: Users, label: 'Mesas atendidas', value: ind ? String(ind.mesas_atendidas) : '—' },
  ]

  return (
    <div className="g-pagina">
      <header className="page-header">
        <div>
          <span className="rotulo">Operação</span>
          <h1 className="page-title g-titulo">Pedidos</h1>
          <p className="page-sub">Histórico e status de cada pedido, direto do banco. Atualiza sozinho.</p>
        </div>
      </header>

      {(isError || indicadores.isError) && (
        <div className="g-alerta" role="alert">
          <WifiOff size={16} />
          Não consegui falar com a API. Verifique se o backend está no ar.
        </div>
      )}

      <div className="g-kpis g-kpis-compactos">
        {cartoes.map((s) => (
          <article key={s.label} className="g-kpi">
            <div className="g-kpi-topo">
              <span>{s.label}</span>
              <s.icon size={16} strokeWidth={1.7} />
            </div>
            {indicadores.isLoading ? <div className="skeleton g-kpi-esq" /> : <strong className="g-kpi-valor num">{s.value}</strong>}
          </article>
        ))}
      </div>

      <div className="g-barra-filtros">
        <div className="g-filtros" role="tablist" aria-label="Filtrar por status">
          {FILTROS.map((f) => (
            <button
              key={f.key}
              role="tab"
              aria-selected={filtro === f.key}
              className={`g-filtro ${filtro === f.key ? 'ativo' : ''}`}
              onClick={() => setFiltro(f.key)}
            >
              {f.label}
              <span className="num">{contagem[f.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <label className="g-busca">
          <Search size={15} />
          <input
            className="field"
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nº, mesa ou item"
            aria-label="Buscar pedidos"
          />
        </label>
      </div>

      <div className="table-wrap g-tabela">
        <table className="data-table">
          <thead>
            <tr>
              <th>Pedido</th>
              <th>Mesa</th>
              <th>Itens</th>
              <th className="g-dir">Total</th>
              <th>Horário</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {isLoading &&
              [0, 1, 2, 3, 4].map((n) => (
                <tr key={n}>
                  <td colSpan={6}>
                    <div className="skeleton g-linha-tabela-esq" />
                  </td>
                </tr>
              ))}

            {filtrados.map((p) => {
              const cfg = STATUS_CFG[p.status]
              const q = quando(p.criado_em)
              return (
                <tr key={p.id}>
                  <td className="t-mono g-id">#{p.id}</td>
                  <td className="g-celula-mesa num">Mesa {String(p.mesa_numero).padStart(2, '0')}</td>
                  <td>
                    <div className="g-itens">
                      {p.itens.map((i) => (
                        <span key={i.id}>
                          {i.produto_nome} <em className="num">×{i.quantidade}</em>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="g-dir g-total num">{brl(p.total)}</td>
                  <td className="g-hora">
                    <span className="t-mono">{q.hora}</span>
                    <small>{q.dia}</small>
                  </td>
                  <td>
                    <span className={`badge ${cfg.badgeCls}`}>
                      {cfg.icon}
                      {cfg.label}
                    </span>
                  </td>
                </tr>
              )
            })}

            {!isLoading && !filtrados.length && (
              <tr>
                <td colSpan={6}>
                  <div className="empty">
                    <div className="empty-icon"><Inbox size={22} strokeWidth={1.7} /></div>
                    <p className="empty-title">{pedidos.length ? 'Nada com esse filtro' : 'Nenhum pedido ainda'}</p>
                    <p className="empty-desc">
                      {pedidos.length
                        ? 'Troque o status ou limpe a busca para ver outros pedidos.'
                        : 'Faça um pedido pelo cardápio da mesa para vê-lo aqui.'}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
