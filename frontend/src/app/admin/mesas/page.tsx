'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { mesasApi } from '@/lib/api'
import type { Mesa, PaginatedResponse } from '@/types'
import { MesaQR } from '@/components/MesaQR'
import { Modal } from '@/components/Modal'
import { QrCode, UtensilsCrossed, Plus, Pencil, Trash2, Users } from 'lucide-react'

type Form = { numero: string; capacidade: string; status: Mesa['status'] }
const EMPTY: Form = { numero: '', capacidade: '4', status: 'disponivel' }

const STATUS_CFG: Record<Mesa['status'], { label: string; badgeCls: string; dotCls: string }> = {
  disponivel: { label: 'Disponível', badgeCls: 'badge-ok',     dotCls: 'dot-ok' },
  ocupada:    { label: 'Ocupada',    badgeCls: 'badge-purple', dotCls: 'g-dot-ocupada' },
  reservada:  { label: 'Reservada',  badgeCls: 'badge-warn',   dotCls: 'dot-warn' },
  manutencao: { label: 'Manutenção', badgeCls: 'badge-gray',   dotCls: 'dot-gray' },
}

const LEGEND = Object.entries(STATUS_CFG).map(([k, v]) => ({ key: k as Mesa['status'], ...v }))

const cardAnim = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
}

export default function MesasPage() {
  const qc = useQueryClient()
  const [form, setForm] = useState<Form>(EMPTY)
  const [editId, setEditId] = useState<number | null>(null)
  const [modal, setModal] = useState(false)
  const [qrMesa, setQrMesa] = useState<number | null>(null)

  const { data, isLoading, isError, refetch } = useQuery<PaginatedResponse<Mesa>>({
    queryKey: ['mesas'], queryFn: mesasApi.listar,
    // Na Vercel não há WebSocket: o salão também precisa atualizar sozinho.
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
  })

  const salvar = useMutation({
    mutationFn: () => editId ? mesasApi.atualizar(editId, form) : mesasApi.criar(form),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['mesas'] }); toast.success(editId ? 'Mesa atualizada.' : 'Mesa criada.'); close() },
    onError: () => toast.error('Não foi possível salvar a mesa.'),
  })

  const excluir = useMutation({
    mutationFn: (id: number) => mesasApi.excluir(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['mesas'] }); toast.success('Mesa removida.') },
    onError: () => toast.error('Não foi possível excluir a mesa.'),
  })

  function open(m?: Mesa) {
    setForm(m ? { numero: String(m.numero), capacidade: String(m.capacidade), status: m.status } : EMPTY)
    setEditId(m?.id ?? null)
    setModal(true)
  }
  function close() { setModal(false); setForm(EMPTY); setEditId(null) }

  const mesas = data?.results ?? []
  const counts = LEGEND.map((l) => ({ ...l, count: mesas.filter((m) => m.status === l.key).length }))
  const lugares = mesas.reduce((s, m) => s + m.capacidade, 0)

  return (
    <div className="g-pagina">
      <header className="page-header">
        <div>
          <span className="rotulo">Salão</span>
          <h1 className="page-title g-titulo">Salão e mesas</h1>
          <p className="page-sub">
            {isLoading
              ? 'Carregando o salão…'
              : isError
                ? 'Não foi possível atualizar agora. Os dados exibidos podem estar desatualizados.'
                : `${mesas.length} mesas · ${lugares} lugares. O status muda sozinho quando o cliente senta e quando a conta fecha.`}
          </p>
        </div>
        <button onClick={() => open()} className="btn btn-primary"><Plus size={16} /> Nova mesa</button>
      </header>

      {!isLoading && mesas.length > 0 && (
        <div className="g-legenda">
          {counts.map((s) => (
            <div key={s.key} className="g-legenda-item">
              <span className={`dot ${s.dotCls}`} />
              <span>{s.label}</span>
              <strong className="num">{s.count}</strong>
            </div>
          ))}
        </div>
      )}

      {isLoading && (
        <div className="g-salao">{[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <div key={i} className="skeleton g-mesa-esq" />)}</div>
      )}

      {!isLoading && isError && mesas.length === 0 && (
        <div className="cartao empty">
          <div className="empty-icon"><UtensilsCrossed size={22} strokeWidth={1.7} /></div>
          <p className="empty-title">Não foi possível carregar o salão</p>
          <p className="empty-desc">Confira a conexão com a API e tente novamente.</p>
          <button onClick={() => refetch()} className="btn btn-primary g-mt">Tentar novamente</button>
        </div>
      )}

      {!isLoading && !isError && mesas.length === 0 && (
        <div className="cartao empty">
          <div className="empty-icon"><UtensilsCrossed size={22} strokeWidth={1.7} /></div>
          <p className="empty-title">Nenhuma mesa cadastrada</p>
          <p className="empty-desc">Adicione as mesas do restaurante para gerar os QR codes e acompanhar a ocupação.</p>
          <button onClick={() => open()} className="btn btn-primary g-mt"><Plus size={15} /> Adicionar mesa</button>
        </div>
      )}

      {!isLoading && mesas.length > 0 && (
        <motion.div className="g-salao" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }} initial="hidden" animate="show">
          <AnimatePresence mode="popLayout">
            {mesas.map((mesa) => {
              const cfg = STATUS_CFG[mesa.status]
              return (
                <motion.article key={mesa.id} variants={cardAnim} exit="exit" layout className={`g-mesa g-mesa-${mesa.status}`}>
                  <div className="g-mesa-topo">
                    <span className={`badge ${cfg.badgeCls}`}><span className={`dot ${cfg.dotCls}`} />{cfg.label}</span>
                    <div className="g-mesa-acoes">
                      <button onClick={() => open(mesa)} className="btn btn-quiet btn-icon btn-xs" aria-label={`Editar mesa ${mesa.numero}`} title="Editar">
                        <Pencil size={13} />
                      </button>
                      <button
                        onClick={() => { if (!confirm(`Excluir a mesa ${mesa.numero}?`)) return; excluir.mutate(mesa.id) }}
                        className="btn btn-quiet btn-icon btn-xs g-excluir"
                        aria-label={`Excluir mesa ${mesa.numero}`}
                        title="Excluir"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="g-mesa-numero">
                    <small>Mesa</small>
                    <strong className="num">{String(mesa.numero).padStart(2, '0')}</strong>
                  </div>
                  <div className="g-mesa-rodape">
                    <span className="g-mesa-lugares"><Users size={13} /> {mesa.capacidade} lugares</span>
                    <button className="btn btn-ghost btn-xs" onClick={() => setQrMesa(mesa.numero)} aria-label={`QR code da mesa ${mesa.numero}`}>
                      <QrCode size={13} /> QR
                    </button>
                  </div>
                </motion.article>
              )
            })}
          </AnimatePresence>
        </motion.div>
      )}

      <Modal open={qrMesa !== null} onClose={() => setQrMesa(null)} title={`Cardápio da mesa ${qrMesa}`}>
        <MesaQR numero={qrMesa ?? 1} />
      </Modal>
      <Modal
        open={modal}
        onClose={close}
        title={editId ? 'Editar mesa' : 'Nova mesa'}
        footer={
          <>
            <button onClick={close} className="btn btn-ghost btn-sm">Cancelar</button>
            <button onClick={() => salvar.mutate()} disabled={salvar.isPending || !form.numero} className="btn btn-primary btn-sm">
              {salvar.isPending ? 'Salvando…' : editId ? 'Salvar' : 'Criar mesa'}
            </button>
          </>
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); salvar.mutate() }}>
          <div className="g-form-duas">
            <div className="form-row">
              <label className="label" htmlFor="mesa-numero">Número</label>
              <input id="mesa-numero" className="field" type="number" min="1" value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} placeholder="1" required />
            </div>
            <div className="form-row">
              <label className="label" htmlFor="mesa-capacidade">Lugares</label>
              <input id="mesa-capacidade" className="field" type="number" min="1" value={form.capacidade} onChange={(e) => setForm({ ...form, capacidade: e.target.value })} />
            </div>
          </div>
          <div className="form-row">
            <label className="label" htmlFor="mesa-status">Status</label>
            <select id="mesa-status" className="field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Mesa['status'] })}>
              {LEGEND.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
          <div className="g-previa">
            <span className={`badge ${STATUS_CFG[form.status].badgeCls}`}><span className={`dot ${STATUS_CFG[form.status].dotCls}`} />{STATUS_CFG[form.status].label}</span>
            <span>prévia do status no salão</span>
          </div>
        </form>
      </Modal>
    </div>
  )
}
