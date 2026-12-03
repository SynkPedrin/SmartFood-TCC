'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { categoriasApi, produtosApi } from '@/lib/api'
import { fotoCardapio } from '@/lib/cardapio'
import { imagemUrl, onImagemErro, miniaturaUrl } from '@/lib/imagem'
import type { Categoria, Produto, PaginatedResponse } from '@/types'
import { Modal } from '@/components/Modal'
import { Switch } from '@/components/catalogo/Switch'
import { Clock, ImageOff, ImagePlus, Pencil, Plus, Search, ShoppingBag, Tag, Trash2 } from 'lucide-react'

/* ─── Formulários ─── */
type CatForm = { nome: string; descricao: string }
const EMPTY_CAT: CatForm = { nome: '', descricao: '' }

type ProdForm = {
  nome: string; descricao: string; preco: string
  categoria: string; disponivel: boolean; tempo_preparo: string
}
const EMPTY_PROD: ProdForm = { nome: '', descricao: '', preco: '', categoria: '', disponivel: true, tempo_preparo: '15' }

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const cardAnim = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
}
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.035 } } }

function useCatalogo() {
  const produtos = useQuery<PaginatedResponse<Produto>>({ queryKey: ['produtos'], queryFn: produtosApi.listar })
  const categorias = useQuery<PaginatedResponse<Categoria>>({ queryKey: ['categorias'], queryFn: categoriasApi.listar })
  return { produtos, categorias }
}

/* ══════════════════════════════════════════════
   CATEGORIAS
══════════════════════════════════════════════ */
function CategoriasTab() {
  const qc = useQueryClient()
  const [form, setForm] = useState<CatForm>(EMPTY_CAT)
  const [editId, setEditId] = useState<number | null>(null)
  const [modal, setModal] = useState(false)
  const { produtos, categorias: catQuery } = useCatalogo()

  const salvar = useMutation({
    mutationFn: () => (editId ? categoriasApi.atualizar(editId, form) : categoriasApi.criar(form)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['categorias'] }); toast.success(editId ? 'Categoria atualizada' : 'Categoria criada'); close() },
    onError: () => toast.error('Erro ao salvar categoria.'),
  })

  const excluir = useMutation({
    mutationFn: (id: number) => categoriasApi.excluir(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['categorias'] }); toast.success('Categoria excluída') },
    onError: () => toast.error('Não consegui excluir. Ela ainda tem produtos?'),
  })

  function open(c?: Categoria) {
    setForm(c ? { nome: c.nome, descricao: c.descricao } : EMPTY_CAT)
    setEditId(c?.id ?? null)
    setModal(true)
  }
  function close() { setModal(false); setForm(EMPTY_CAT); setEditId(null) }

  const categorias = catQuery.data?.results ?? []
  const todos = produtos.data?.results ?? []
  const isLoading = catQuery.isLoading

  return (
    <div>
      <div className="cat-barra">
        <p className="cat-contagem">
          {isLoading ? 'Carregando…' : `${categorias.length} ${categorias.length === 1 ? 'categoria' : 'categorias'}`}
        </p>
        <button onClick={() => open()} className="btn btn-primary">
          <Plus size={16} /> Nova categoria
        </button>
      </div>

      {isLoading && (
        <div className="cat-grade">
          {[1, 2, 3].map((i) => (
            <div key={i} className="cartao cat-esqueleto">
              <div className="skeleton" style={{ height: 16, width: '40%' }} />
              <div className="skeleton" style={{ height: 13, width: '75%' }} />
            </div>
          ))}
        </div>
      )}

      {!isLoading && categorias.length === 0 && (
        <div className="empty cartao">
          <div className="empty-icon"><Tag size={22} /></div>
          <p className="empty-title">Nenhuma categoria</p>
          <p className="empty-desc">Crie a primeira categoria para organizar o cardápio.</p>
          <button onClick={() => open()} className="btn btn-primary cat-empty-btn"><Plus size={15} /> Criar categoria</button>
        </div>
      )}

      {!isLoading && categorias.length > 0 && (
        <motion.div variants={stagger} initial="hidden" animate="show" className="cat-grade">
          <AnimatePresence mode="popLayout">
            {categorias.map((cat) => {
              const itens = todos.filter((p) => p.categoria === cat.id)
              const fotos = itens.map((p) => fotoCardapio(p)).filter(Boolean).slice(0, 4) as string[]
              return (
                <motion.article key={cat.id} variants={cardAnim} exit="exit" layout className="cartao cat-card">
                  <div className="cat-card-fotos" aria-hidden>
                    {fotos.length > 0 ? (
                      fotos.map((f, i) => <img key={i} src={miniaturaUrl(f)} onError={onImagemErro} alt="" loading="lazy" />)
                    ) : (
                      <span className="cat-card-sem"><ImageOff size={18} /></span>
                    )}
                  </div>
                  <div className="cat-card-corpo">
                    <div className="cat-card-linha">
                      <h3>{cat.nome}</h3>
                      <span className={`badge ${cat.ativo ? 'badge-ok' : 'badge-gray'}`}>{cat.ativo ? 'Ativa' : 'Inativa'}</span>
                    </div>
                    <p className={cat.descricao ? '' : 'cat-vazio'}>{cat.descricao || 'Sem descrição'}</p>
                  </div>
                  <footer className="cat-card-rodape">
                    <span className="num">{itens.length} {itens.length === 1 ? 'produto' : 'produtos'}</span>
                    <div className="cat-acoes">
                      <button onClick={() => open(cat)} className="btn btn-quiet btn-icon btn-sm" aria-label={`Editar ${cat.nome}`} title="Editar"><Pencil size={15} /></button>
                      <button onClick={() => { if (!confirm(`Excluir "${cat.nome}"?`)) return; excluir.mutate(cat.id) }} className="btn btn-quiet btn-icon btn-sm cat-excluir" aria-label={`Excluir ${cat.nome}`} title="Excluir"><Trash2 size={15} /></button>
                    </div>
                  </footer>
                </motion.article>
              )
            })}
          </AnimatePresence>
        </motion.div>
      )}

      <Modal
        open={modal}
        onClose={close}
        title={editId ? 'Editar categoria' : 'Nova categoria'}
        footer={
          <>
            <button onClick={close} className="btn btn-ghost">Cancelar</button>
            <button onClick={() => salvar.mutate()} disabled={salvar.isPending || !form.nome.trim()} className="btn btn-primary">
              {salvar.isPending ? 'Salvando…' : editId ? 'Salvar alterações' : 'Criar categoria'}
            </button>
          </>
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); salvar.mutate() }}>
          <div className="form-row">
            <label className="label" htmlFor="cat-nome">Nome</label>
            <input id="cat-nome" className="field" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Pratos principais" required autoFocus />
          </div>
          <div className="form-row">
            <label className="label" htmlFor="cat-desc">Descrição <span className="cat-opcional">opcional</span></label>
            <textarea id="cat-desc" className="field" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Uma linha que o cliente vê no totem" rows={3} />
          </div>
        </form>
      </Modal>
    </div>
  )
}

/* ══════════════════════════════════════════════
   PRODUTOS
══════════════════════════════════════════════ */
function ProdutosTab() {
  const qc = useQueryClient()
  const [form, setForm] = useState<ProdForm>(EMPTY_PROD)
  const [foto, setFoto] = useState<File | null>(null)
  const [fotoAtual, setFotoAtual] = useState<string | null>(null)
  const [mostrarSemFoto, setMostrarSemFoto] = useState(false)
  const [busca, setBusca] = useState('')
  const [filtroCat, setFiltroCat] = useState<number | 'todas'>('todas')
  const [editId, setEditId] = useState<number | null>(null)
  const [modal, setModal] = useState(false)
  const { produtos: prodQuery, categorias: catQuery } = useCatalogo()

  // Prévia da foto escolhida antes de enviar.
  const previa = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto])
  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa) }, [previa])

  const salvar = useMutation({
    mutationFn: () => {
      let dados: ProdForm | FormData = form
      if (foto) { const fd = new FormData(); Object.entries(form).forEach(([k, v]) => fd.append(k, String(v))); fd.append('imagem', foto); dados = fd }
      return editId ? produtosApi.atualizar(editId, dados) : produtosApi.criar(dados)
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['produtos'] }); toast.success(editId ? 'Produto atualizado' : 'Produto criado'); close() },
    onError: () => toast.error('Erro ao salvar produto.'),
  })

  const excluir = useMutation({
    mutationFn: (id: number) => produtosApi.excluir(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['produtos'] }); toast.success('Produto excluído') },
    onError: () => toast.error('Erro ao excluir.'),
  })

  // Disponibilidade direto no cartão: o cliente deixa de ver na hora.
  const alternar = useMutation({
    mutationFn: ({ id, disponivel }: { id: number; disponivel: boolean }) => produtosApi.atualizar(id, { disponivel }),
    onSuccess: (_r, { disponivel }) => { qc.invalidateQueries({ queryKey: ['produtos'] }); toast.success(disponivel ? 'Voltou ao cardápio' : 'Pausado no cardápio') },
    onError: () => toast.error('Não consegui mudar a disponibilidade.'),
  })

  function open(p?: Produto) {
    setFoto(null)
    setFotoAtual(p ? fotoCardapio(p) : null)
    setForm(p ? { nome: p.nome, descricao: p.descricao, preco: p.preco, categoria: String(p.categoria), disponivel: p.disponivel, tempo_preparo: String(p.tempo_preparo) } : EMPTY_PROD)
    setEditId(p?.id ?? null)
    setModal(true)
  }
  function close() { setModal(false); setForm(EMPTY_PROD); setEditId(null); setFoto(null) }

  const todos = prodQuery.data?.results ?? []
  const semFoto = todos.filter((p) => !fotoCardapio(p)).length
  const categorias = catQuery.data?.results ?? []
  const termo = busca.trim().toLowerCase()
  const produtos = todos
    .filter((p) => mostrarSemFoto || fotoCardapio(p))
    .filter((p) => filtroCat === 'todas' || p.categoria === filtroCat)
    .filter((p) => !termo || p.nome.toLowerCase().includes(termo) || p.descricao?.toLowerCase().includes(termo))
  const isLoading = prodQuery.isLoading
  const imagemModal = previa ?? (fotoAtual ? imagemUrl(fotoAtual) : null)

  return (
    <div>
      <div className="cat-barra">
        <label className="cat-busca">
          <Search size={16} />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto" aria-label="Buscar produto" />
        </label>
        <button onClick={() => open()} className="btn btn-primary"><Plus size={16} /> Novo produto</button>
      </div>

      <div className="cat-filtros" role="toolbar" aria-label="Filtrar por categoria">
        <button className={`cat-chip ${filtroCat === 'todas' ? 'ativo' : ''}`} onClick={() => setFiltroCat('todas')}>
          Todas <span className="num">{todos.filter((p) => mostrarSemFoto || fotoCardapio(p)).length}</span>
        </button>
        {categorias.map((c) => (
          <button key={c.id} className={`cat-chip ${filtroCat === c.id ? 'ativo' : ''}`} onClick={() => setFiltroCat(c.id)}>
            {c.nome} <span className="num">{todos.filter((p) => p.categoria === c.id && (mostrarSemFoto || fotoCardapio(p))).length}</span>
          </button>
        ))}
        {semFoto > 0 && (
          <label className="cat-semfoto">
            <Switch checked={mostrarSemFoto} onChange={setMostrarSemFoto} label="Mostrar cadastros sem foto" />
            {semFoto} sem foto (ocultos no totem)
          </label>
        )}
      </div>

      {isLoading && (
        <div className="prod-grade">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="cartao prod-card">
              <div className="skeleton prod-foto" />
              <div className="prod-corpo"><div className="skeleton" style={{ height: 14, width: '60%' }} /><div className="skeleton" style={{ height: 22, width: '35%' }} /></div>
            </div>
          ))}
        </div>
      )}

      {!isLoading && produtos.length === 0 && (
        <div className="empty cartao">
          <div className="empty-icon"><ShoppingBag size={22} /></div>
          <p className="empty-title">{todos.length === 0 ? 'Nenhum produto' : 'Nada encontrado'}</p>
          <p className="empty-desc">{todos.length === 0 ? 'Adicione os primeiros itens ao cardápio.' : 'Tente outro termo ou outra categoria.'}</p>
          {todos.length === 0 && <button onClick={() => open()} className="btn btn-primary cat-empty-btn"><Plus size={15} /> Adicionar produto</button>}
        </div>
      )}

      {!isLoading && produtos.length > 0 && (
        <motion.div variants={stagger} initial="hidden" animate="show" className="prod-grade">
          <AnimatePresence mode="popLayout">
            {produtos.map((prod) => {
              const f = fotoCardapio(prod)
              return (
                <motion.article key={prod.id} variants={cardAnim} exit="exit" layout className={`cartao prod-card ${prod.disponivel ? '' : 'pausado'}`}>
                  <div className="prod-foto">
                    {f ? (
                      <img src={miniaturaUrl(f)} onError={onImagemErro} alt={prod.nome} loading="lazy" />
                    ) : (
                      <span className="prod-semfoto"><ImageOff size={20} /> Sem foto</span>
                    )}
                    {prod.categoria_detalhe && <span className="prod-categoria">{prod.categoria_detalhe.nome}</span>}
                    {!prod.disponivel && <span className="prod-pausa">Pausado</span>}
                  </div>
                  <div className="prod-corpo">
                    <h3>{prod.nome}</h3>
                    {prod.descricao && <p>{prod.descricao}</p>}
                    <div className="prod-preco">
                      <strong className="num">{brl.format(Number(prod.preco))}</strong>
                      <span><Clock size={13} /> {prod.tempo_preparo} min</span>
                    </div>
                  </div>
                  <footer className="prod-rodape">
                    <label className="prod-disp">
                      <Switch
                        checked={prod.disponivel}
                        disabled={alternar.isPending && alternar.variables?.id === prod.id}
                        onChange={(v) => alternar.mutate({ id: prod.id, disponivel: v })}
                        label={`${prod.nome} disponível`}
                      />
                      {prod.disponivel ? 'Disponível' : 'Indisponível'}
                    </label>
                    <div className="cat-acoes">
                      <button onClick={() => open(prod)} className="btn btn-quiet btn-icon btn-sm" aria-label={`Editar ${prod.nome}`} title="Editar"><Pencil size={15} /></button>
                      <button onClick={() => { if (!confirm(`Excluir "${prod.nome}"?`)) return; excluir.mutate(prod.id) }} className="btn btn-quiet btn-icon btn-sm cat-excluir" aria-label={`Excluir ${prod.nome}`} title="Excluir"><Trash2 size={15} /></button>
                    </div>
                  </footer>
                </motion.article>
              )
            })}
          </AnimatePresence>
        </motion.div>
      )}

      <Modal
        open={modal}
        onClose={close}
        size="lg"
        title={editId ? 'Editar produto' : 'Novo produto'}
        footer={
          <>
            <button onClick={close} className="btn btn-ghost">Cancelar</button>
            <button onClick={() => salvar.mutate()} disabled={salvar.isPending || !form.nome.trim() || !form.preco || !form.categoria} className="btn btn-primary">
              {salvar.isPending ? 'Salvando…' : editId ? 'Salvar alterações' : 'Criar produto'}
            </button>
          </>
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); salvar.mutate() }}>
          <label className="prod-upload">
            <span className="prod-upload-img">
              {imagemModal ? <img src={imagemModal} onError={onImagemErro} alt="" /> : <ImagePlus size={22} />}
            </span>
            <span className="prod-upload-txt">
              <strong>{imagemModal ? 'Trocar foto' : 'Enviar foto'}</strong>
              <small>PNG, JPEG ou WebP, até 5 MB. Sem foto, o produto não aparece no totem.</small>
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f && f.size > 5 * 1024 * 1024) { toast.error('A foto deve ter até 5 MB.'); e.target.value = ''; return }
                setFoto(f ?? null)
              }}
            />
          </label>
          <div className="form-row">
            <label className="label" htmlFor="prod-nome">Nome</label>
            <input id="prod-nome" className="field" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Frango grelhado" required />
          </div>
          <div className="form-row">
            <label className="label" htmlFor="prod-desc">Descrição</label>
            <textarea id="prod-desc" className="field" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Ingredientes e o que torna o prato especial" rows={2} />
          </div>
          <div className="cat-form-3">
            <div className="form-row">
              <label className="label" htmlFor="prod-preco">Preço (R$)</label>
              <input id="prod-preco" className="field num" type="number" step="0.01" min="0" value={form.preco} onChange={(e) => setForm({ ...form, preco: e.target.value })} placeholder="0,00" required />
            </div>
            <div className="form-row">
              <label className="label" htmlFor="prod-tempo">Preparo (min)</label>
              <input id="prod-tempo" className="field num" type="number" min="1" value={form.tempo_preparo} onChange={(e) => setForm({ ...form, tempo_preparo: e.target.value })} />
            </div>
            <div className="form-row">
              <label className="label" htmlFor="prod-cat">Categoria</label>
              <select id="prod-cat" className="field" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} required>
                <option value="">Selecione</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
          </div>
          <div className="cat-toggle-linha">
            <div>
              <strong>Disponível no cardápio</strong>
              <small>{form.disponivel ? 'Os clientes veem e podem pedir' : 'Fica oculto no totem'}</small>
            </div>
            <Switch checked={form.disponivel} onChange={(v) => setForm({ ...form, disponivel: v })} label="Disponível no cardápio" />
          </div>
        </form>
      </Modal>
    </div>
  )
}

/* ══════════════════════════════════════════════
   PÁGINA
══════════════════════════════════════════════ */
type Tab = 'categorias' | 'produtos'

export default function CardapioPage() {
  const [tab, setTab] = useState<Tab>('produtos')
  const { produtos, categorias } = useCatalogo()
  const todos = produtos.data?.results ?? []
  const disponiveis = todos.filter((p) => p.disponivel && fotoCardapio(p)).length
  const precos = todos.map((p) => Number(p.preco)).filter((n) => n > 0)
  const ticket = precos.length ? precos.reduce((a, b) => a + b, 0) / precos.length : 0

  return (
    <div className="cat-pagina">
      <header className="page-header">
        <div>
          <span className="rotulo">Catálogo</span>
          <h1 className="page-title cat-titulo">Cardápio</h1>
          <p className="page-sub">O que o cliente vê no totem. Mudou aqui, mudou na mesa.</p>
        </div>
        <div className="segmented" role="tablist" aria-label="Seção do cardápio">
          {([
            { key: 'produtos', icon: ShoppingBag, label: 'Produtos' },
            { key: 'categorias', icon: Tag, label: 'Categorias' },
          ] as { key: Tab; icon: typeof Tag; label: string }[]).map((t) => {
            const Icon = t.icon
            const active = tab === t.key
            return (
              <button key={t.key} role="tab" aria-selected={active} onClick={() => setTab(t.key)} className={active ? 'seg-active' : ''}>
                <Icon size={15} />
                {t.label}
              </button>
            )
          })}
        </div>
      </header>

      <dl className="cat-resumo">
        <div><dt>Produtos</dt><dd className="num">{produtos.isLoading ? '–' : todos.length}</dd></div>
        <div><dt>No totem agora</dt><dd className="num">{produtos.isLoading ? '–' : disponiveis}</dd></div>
        <div><dt>Categorias</dt><dd className="num">{categorias.isLoading ? '–' : categorias.data?.results.length ?? 0}</dd></div>
        <div><dt>Preço médio</dt><dd className="num">{produtos.isLoading ? '–' : brl.format(ticket)}</dd></div>
      </dl>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {tab === 'categorias' ? <CategoriasTab /> : <ProdutosTab />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
