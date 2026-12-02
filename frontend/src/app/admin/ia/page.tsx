'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { ArrowUp, BookPlus, Brain, ChevronRight, Cpu, RotateCcw } from 'lucide-react'
import Markdown from '@/components/Markdown'
import { MascoteIA } from '@/components/MascoteIA'
import PontosDeAtencao from '@/components/PontosDeAtencao'
import { VideoGradiente } from '@/components/marca/VideoGradiente'
import { useIAChat, nextChatId, type ChatMsg } from '@/lib/ia/useChat'
import { saudacaoAdmin, useContasCerebro } from '@/lib/ia/useContas'
import { TOKEN_KEY } from '@/lib/api'
import { useBrand } from '@/lib/brand/BrandContext'

const SUGESTOES = [
  { label: 'Diagnóstico agora', detalhe: 'As 3 ações mais importantes', prompt: 'Faça um diagnóstico do restaurante agora e diga as 3 ações mais importantes.' },
  { label: 'Resumo do dia', detalhe: 'Vendas, receita e ticket médio', prompt: 'Mostre o resumo de vendas, receita, ticket médio e pedidos de hoje.' },
  { label: 'Raio-x do cardápio', detalhe: 'Produtos, preços e lacunas', prompt: 'Analise meu cardápio atual: quantos produtos e categorias existem, faixa de preços e o que está faltando.' },
  { label: 'Ideia de promoção', detalhe: 'Só com pratos que existem', prompt: 'Sugira uma promoção usando os pratos que realmente existem no meu cardápio.' },
  { label: 'Descrição de prato', detalhe: 'Bacon Burger mais apetitoso', prompt: 'Reescreva a descrição do Bacon Burger para ficar mais apetitosa, em até 140 caracteres.' },
  { label: 'Aumentar vendas', detalhe: '3 melhorias concretas', prompt: 'Com base nos produtos cadastrados, sugira 3 melhorias concretas para aumentar as vendas.' },
  { label: 'Cardápio incompleto', detalhe: 'Sem descrição ou indisponível', prompt: 'Quais produtos estão sem descrição ou indisponíveis no cardápio atual?' },
]

const autorizacao = (): Record<string, string> => {
  const t = typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY)
  return t ? { Authorization: `Token ${t}` } : {}
}

export default function IAPage() {
  const { brand } = useBrand()
  const { contas } = useContasCerebro()
  const conta = contas.find((c) => c.slug === brand.accountId)

  const inicial = (): ChatMsg => ({ id: nextChatId(), role: 'assistant', content: saudacaoAdmin(conta) })
  const { messages, loading, send, reset, dadosParciais } = useIAChat('admin', [inicial()])
  const [input, setInput] = useState('')
  const listaRef = useRef<HTMLDivElement>(null)
  const campoRef = useRef<HTMLTextAreaElement>(null)

  // A saudação nasce antes do cérebro carregar. Quando a persona chega e a
  // conversa ainda não começou, refaz a saudação com o nome certo.
  useEffect(() => {
    if (conta && messages.length === 1 && messages[0].role === 'assistant') reset(inicial())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conta?.slug, conta?.iaNome])

  // Aquece o modelo ao abrir a tela: a primeira pergunta não paga o carregamento.
  useEffect(() => {
    fetch('/api/ia/aquecer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...autorizacao() },
      body: JSON.stringify({ mode: 'admin', conta: brand.accountId }),
    }).catch(() => {})
  }, [brand.accountId])

  // Ensinar ao cérebro
  const [aprendizado, setAprendizado] = useState('')
  const [salvando, setSalvando] = useState(false)

  // Rola só a lista de mensagens, nunca a janela.
  useEffect(() => {
    const lista = listaRef.current
    if (!lista || messages.length <= 1) return
    lista.scrollTo({ top: lista.scrollHeight, behavior: 'smooth' })
  }, [messages])

  // O campo cresce com o texto (até ~6 linhas).
  useEffect(() => {
    const el = campoRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`
  }, [input])

  function submit(text: string) {
    if (!text.trim() || loading) return
    send(text)
    setInput('')
  }

  /** Grava o aprendizado como memória da conta. Vale a partir da próxima resposta. */
  async function ensinar() {
    const texto = aprendizado.trim()
    if (!texto || salvando) return
    setSalvando(true)
    try {
      const res = await fetch('/api/ia/memoria', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...autorizacao() },
        body: JSON.stringify({ conta: brand.accountId, texto }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? `Erro ${res.status}`)
      setAprendizado('')
      toast.success('Memória salva. Vale a partir da próxima resposta.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não consegui gravar no cérebro')
    } finally {
      setSalvando(false)
    }
  }

  const conversaVazia = messages.length <= 1
  const nomeIA = conta?.iaNome || 'Assistente'

  return (
    <div className="ia-pagina">
      {/* ── Cabeçalho com o gradiente vivo ── */}
      <header className="ia-topo">
        <VideoGradiente />
        <div className="ia-topo-dentro">
          <MascoteIA tamanho={60} pensando={loading} />
          <div className="ia-topo-texto">
            <span className="ia-topo-rotulo">Assistente IA</span>
            <h1>
              {nomeIA} <span className="t-serif">conhece a casa.</span>
            </h1>
            <div className="ia-chips">
              <span className="ia-chip">
                <Brain size={13} />
                {conta ? <>Cérebro: <strong>{conta.nome}</strong></> : <>Sem cérebro para <code>{brand.accountId}</code></>}
              </span>
              <span className="ia-chip"><Cpu size={13} /> {dadosParciais ? 'Dados parciais: confira antes de agir' : 'Dados ao vivo do banco'}</span>
            </div>
          </div>
          <button type="button" onClick={() => { reset(inicial()); setInput('') }} className="btn btn-ghost btn-sm ia-nova" disabled={conversaVazia && !loading}>
            <RotateCcw size={14} /> Nova conversa
          </button>
        </div>
      </header>

      <div className="ia-grade">
        {/* ── Conversa ── */}
        <section className="ia-chat" aria-label="Conversa com o assistente">
          <div ref={listaRef} className="ia-mensagens" aria-live="polite">
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  className={`ia-msg ${msg.role === 'user' ? 'eu' : 'ela'} ${msg.error ? 'erro' : ''}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                >
                  {msg.role === 'assistant' && <MascoteIA tamanho={34} pensando={!!msg.streaming} />}
                  <div className="ia-bolha">
                    {msg.role === 'assistant' ? (
                      msg.content ? (
                        <>
                          <Markdown>{msg.content}</Markdown>
                          {msg.streaming && <span className="ia-cursor" aria-hidden />}
                        </>
                      ) : (
                        <span className="ia-digitando" aria-label="Pensando"><i /><i /><i /></span>
                      )
                    ) : (
                      msg.content
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {conversaVazia && (
              <div className="ia-comecar">
                <span className="eyebrow">Comece por aqui</span>
                <div className="ia-comecar-grade">
                  {SUGESTOES.slice(0, 4).map((s) => (
                    <button key={s.label} type="button" onClick={() => submit(s.prompt)} disabled={loading}>
                      <strong>{s.label}</strong>
                      <span>{s.detalhe}</span>
                      <ChevronRight size={15} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <form className="ia-compositor" onSubmit={(e) => { e.preventDefault(); submit(input) }}>
            <textarea
              ref={campoRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(input) } }}
              placeholder={`Pergunte para ${nomeIA}…`}
              rows={1}
              aria-label="Sua pergunta"
            />
            <button type="submit" className="ia-enviar" disabled={!input.trim() || loading} aria-label="Enviar pergunta">
              <ArrowUp size={18} />
            </button>
          </form>
          <p className="ia-dica">Enter envia · Shift + Enter quebra a linha · preço e disponibilidade sempre vêm do banco</p>
        </section>

        {/* ── Coluna lateral ── */}
        <aside className="ia-lado">
          <PontosDeAtencao onPerguntar={submit} ocupado={loading} />

          <div className="ia-cartao">
            <h3>Atalhos</h3>
            <div className="ia-atalhos">
              {SUGESTOES.map((s) => (
                <button key={s.label} type="button" onClick={() => submit(s.prompt)} disabled={loading}>
                  <span>{s.label}</span>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          </div>

          <div className="ia-cartao">
            <h3><BookPlus size={15} /> Ensinar ao cérebro</h3>
            <p>
              Uma regra ou preferência da casa. Fica salva como memória {conta ? `de ${conta.nome}` : 'da conta'} e vale a
              partir da próxima resposta.
            </p>
            <textarea
              className="field"
              value={aprendizado}
              onChange={(e) => setAprendizado(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ensinar() } }}
              placeholder="Ex.: não oferecer sobremesa no almoço de semana."
              rows={3}
              maxLength={600}
            />
            <button type="button" onClick={ensinar} disabled={!aprendizado.trim() || salvando} className="btn btn-primary btn-sm btn-block">
              <BookPlus size={14} /> {salvando ? 'Gravando…' : 'Memorizar'}
            </button>
          </div>

          <p className="ia-nota">
            O Claude é o motor principal. Se ele não responder, Ollama ou Groq entram como contingência e,
            por último, um assistente por regras, sempre identificado.
          </p>
        </aside>
      </div>
    </div>
  )
}
