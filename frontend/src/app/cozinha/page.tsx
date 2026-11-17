'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { ArrowRight, Bell, Check, CheckCircle2, ChefHat, Home, Radio, RefreshCw, WifiOff } from 'lucide-react'
import { SFMark } from '@/components/marca/SFMark'
import { useBrand } from '@/lib/brand/BrandContext'
import { pedidosApi } from '@/lib/api'
import { useFilaAoVivo } from '@/lib/pedidos/useFilaAoVivo'
import type { PaginatedResponse, Pedido, PedidoStatus } from '@/types'

/** A fila da cozinha é o recorte aberto do pedido: recebido, em preparo, pronto. */
type Coluna = Extract<PedidoStatus, 'recebido' | 'preparando' | 'pronto'>

/** Sem estimativa do pedido, este é o tempo (min) a partir do qual ele está atrasado. */
const LIMITE_PADRAO = 20
/** Pronto esperando no passe há mais que isso esfria: pede para levar. */
const LIMITE_PASSE = 5

/** Busca periódica: rápida quando o WebSocket está fora, folgada quando está no ar. */
const INTERVALO_SEM_SOCKET = 5_000
const INTERVALO_COM_SOCKET = 30_000

/** Pedido que entrou há menos disso ainda "acende" para chamar o olhar. */
const RECENTE_MS = 45_000

const COLS: { key: Coluna; label: string; cor: string; acao: string; proximo: PedidoStatus; vazio: string }[] = [
  { key: 'recebido', label: 'Novos', cor: '#b292ff', acao: 'Iniciar preparo', proximo: 'preparando', vazio: 'Nenhum pedido novo' },
  { key: 'preparando', label: 'Em preparo', cor: '#5cc8ff', acao: 'Marcar pronto', proximo: 'pronto', vazio: 'Nada no fogo agora' },
  { key: 'pronto', label: 'Prontos', cor: '#00e0b8', acao: 'Entregue na mesa', proximo: 'entregue', vazio: 'Passe livre' },
]

type Urgencia = 'ok' | 'atencao' | 'atrasado'

const agora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

function useRelogio() {
  // Começa vazio de propósito: a hora do servidor nunca bate com a do navegador
  // e a diferença quebrava a hidratação do React. O tique de 1 s também
  // re-renderiza a fila, o que mantém os cronômetros dos cartões andando.
  const [hora, setHora] = useState('')
  useEffect(() => {
    const primeiro = setTimeout(() => setHora(agora()), 0)
    const id = setInterval(() => setHora(agora()), 1000)
    return () => { clearTimeout(primeiro); clearInterval(id) }
  }, [])
  return hora
}

/** Minutos desde um instante. */
function minutosDesde(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
}

/** Formata a espera de um jeito legível num monitor a dois metros. */
function formatarEspera(min: number): string {
  if (min < 1) return '< 1 min'
  if (min < 60) return `${min} min`
  if (min < 120) return `1 h ${String(min - 60).padStart(2, '0')}`
  return '> 2 h'
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Quanto tempo esse pedido está esperando nesta etapa, e quão urgente isso é. */
function situacao(pedido: Pedido, coluna: Coluna): { min: number; limite: number; urgencia: Urgencia; rotulo: string } {
  if (coluna === 'pronto') {
    // No passe conta o tempo desde que ficou pronto: comida esfriando.
    const min = minutosDesde(pedido.atualizado_em)
    const urgencia: Urgencia = min >= LIMITE_PASSE ? 'atrasado' : min >= LIMITE_PASSE - 2 ? 'atencao' : 'ok'
    return { min, limite: LIMITE_PASSE, urgencia, rotulo: 'no passe' }
  }
  const min = minutosDesde(pedido.criado_em)
  const limite = pedido.tempo_preparo_estimado > 0 ? pedido.tempo_preparo_estimado : LIMITE_PADRAO
  const urgencia: Urgencia = min > limite ? 'atrasado' : min >= limite * 0.7 ? 'atencao' : 'ok'
  return { min, limite, urgencia, rotulo: `de ${limite} min` }
}

const cardAnim = {
  hidden: { opacity: 0, y: 14, scale: 0.97 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 300, damping: 28 } },
  exit: { opacity: 0, scale: 0.94, transition: { duration: 0.2 } },
}

/** Sem login: a cozinha roda num monitor fixo. A API só deixa ler a fila
 *  aberta e avançar o preparo; cancelar e o resto continuam com a equipe. */
export default function CozinhaPage() {
  return <Cozinha />
}

function Cozinha() {
  const { brand } = useBrand()
  const relogio = useRelogio()
  const queryClient = useQueryClient()

  // O WebSocket avisa na hora que a fila mudou; a busca periódica fica como
  // rede de segurança e desacelera quando o socket está no ar.
  const { conectado } = useFilaAoVivo(() => {
    queryClient.invalidateQueries({ queryKey: ['pedidos'] })
  })

  const { data, isError, isFetching, refetch } = useQuery<PaginatedResponse<Pedido>>({
    queryKey: ['pedidos', 'fila'],
    queryFn: () => pedidosApi.listar({ aberto: true }),
    refetchInterval: conectado ? INTERVALO_COM_SOCKET : INTERVALO_SEM_SOCKET,
    refetchOnWindowFocus: true,
  })

  const pedidos = data?.results ?? []

  const mudarStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: PedidoStatus }) => pedidosApi.mudarStatus(id, status),
    onSuccess: (_res, { status }) => {
      queryClient.invalidateQueries({ queryKey: ['pedidos'] })
      queryClient.invalidateQueries({ queryKey: ['mesas'] })
      toast.success(status === 'preparando' ? 'Preparo iniciado' : status === 'pronto' ? 'Pedido pronto' : 'Pedido entregue')
    },
    onError: () => toast.error('Não consegui atualizar o pedido'),
  })

  // Mais antigo primeiro: é a ordem em que a cozinha trabalha.
  const porStatus = (s: Coluna) =>
    pedidos.filter((p) => p.status === s).sort((a, b) => a.criado_em.localeCompare(b.criado_em))
  const novos = porStatus('recebido').length
  const atrasados = pedidos.filter((p) => p.status !== 'entregue' && p.status !== 'cancelado' && situacao(p, p.status as Coluna).urgencia === 'atrasado').length

  return (
    <div className="kds">
      <header className="kds-topo">
        <div className="kds-marca">
          <SFMark size={34} cor="#fff" />
          <div>
            <strong>Cozinha</strong>
            <span>{brand.name}</span>
          </div>
        </div>

        <div className="kds-status">
          <AnimatePresence>
            {novos > 0 && (
              <motion.span
                key="novos"
                className="kds-chip kds-chip-novo"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
              >
                <Bell size={14} /> {novos} novo{novos > 1 ? 's' : ''}
              </motion.span>
            )}
          </AnimatePresence>
          {atrasados > 0 && (
            <span className="kds-chip kds-chip-atraso">{atrasados} atrasado{atrasados > 1 ? 's' : ''}</span>
          )}
          <span
            className={`kds-chip ${conectado ? 'kds-chip-vivo' : ''}`}
            title={conectado ? 'Recebendo pedidos em tempo real' : 'Sem tempo real: atualizando a cada 5 s'}
          >
            {conectado ? <i className="kds-pulso" aria-hidden /> : <Radio size={14} />}
            {conectado ? 'Ao vivo' : 'Periódico'}
          </span>
          {isError && (
            <span className="kds-chip kds-chip-atraso">
              <WifiOff size={14} /> Sem conexão com a API
            </span>
          )}
        </div>

        <div className="kds-acoes-topo">
          <time className="kds-relogio" suppressHydrationWarning>{relogio || '--:--:--'}</time>
          <button onClick={() => refetch()} disabled={isFetching} className="kds-btn-topo" aria-label="Atualizar a fila" title="Atualizar">
            <RefreshCw size={16} className={isFetching ? 'spin' : undefined} />
          </button>
          <Link href="/" className="kds-btn-topo" aria-label="Início" title="Início">
            <Home size={16} />
          </Link>
        </div>
      </header>

      <main className="kds-colunas">
        {COLS.map((col) => {
          const lista = porStatus(col.key)
          return (
            <section key={col.key} className="kds-col" style={{ '--col': col.cor } as React.CSSProperties} aria-label={col.label}>
              <header className="kds-col-topo">
                <span className="kds-col-ponto" aria-hidden />
                <h2>{col.label}</h2>
                <b className="num" key={lista.length}>{lista.length}</b>
              </header>

              <div className="kds-col-corpo">
                {lista.length === 0 && (
                  <div className="kds-vazio">
                    <CheckCircle2 size={30} strokeWidth={1.5} />
                    <p>{col.vazio}</p>
                  </div>
                )}

                <AnimatePresence initial={false}>
                  {lista.map((pedido) => {
                    const s = situacao(pedido, col.key)
                    const recente = col.key === 'recebido' && Date.now() - new Date(pedido.criado_em).getTime() < RECENTE_MS
                    const progresso = Math.min(100, (s.min / s.limite) * 100)
                    return (
                      <motion.article
                        key={pedido.id}
                        variants={cardAnim}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        layout
                        className={`kds-card u-${s.urgencia}${recente ? ' recente' : ''}`}
                      >
                        <div className="kds-card-topo">
                          <div className="kds-mesa">
                            <small>Mesa</small>
                            <strong className="num">{String(pedido.mesa_numero).padStart(2, '0')}</strong>
                          </div>
                          <div className="kds-tempo">
                            <span className="kds-tempo-valor num">{formatarEspera(s.min)}</span>
                            <span className="kds-tempo-rotulo">
                              {s.urgencia === 'atrasado' ? (col.key === 'pronto' ? 'esfriando' : 'atrasado') : s.rotulo}
                            </span>
                          </div>
                        </div>

                        <div className="kds-barra" aria-hidden>
                          <i style={{ width: `${progresso}%` }} />
                        </div>

                        <div className="kds-meta">
                          <span>Pedido #{pedido.id}</span>
                          <span>entrou {hora(pedido.criado_em)}</span>
                          {recente && <span className="kds-selo-novo">Novo</span>}
                        </div>

                        <ul className="kds-itens">
                          {pedido.itens.map((item) => (
                            <li key={item.id}>
                              <span className="kds-qtd num">{item.quantidade}×</span>
                              <span className="kds-item-nome">
                                {item.produto_nome}
                                {item.observacao && <em className="kds-obs">{item.observacao}</em>}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {pedido.observacao && <p className="kds-obs kds-obs-pedido">{pedido.observacao}</p>}

                        <button
                          className={`kds-acao kds-acao-${col.key}`}
                          onClick={() => mudarStatus.mutate({ id: pedido.id, status: col.proximo })}
                          disabled={mudarStatus.isPending && mudarStatus.variables?.id === pedido.id}
                        >
                          {col.key === 'recebido' ? <ChefHat size={18} /> : col.key === 'preparando' ? <Check size={18} /> : <ArrowRight size={18} />}
                          {col.acao}
                        </button>
                      </motion.article>
                    )
                  })}
                </AnimatePresence>
              </div>
            </section>
          )
        })}
      </main>
    </div>
  )
}
