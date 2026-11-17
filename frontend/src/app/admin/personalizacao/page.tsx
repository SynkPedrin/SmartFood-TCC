'use client'

import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { ArrowRight, Brain, Check, ImagePlus, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useBrand } from '@/lib/brand/BrandContext'
import { BrandLogo } from '@/components/BrandLogo'
import { imageToDataUrl } from '@/lib/brand/image'
import { readableOn } from '@/lib/brand/color'
import { useContasCerebro } from '@/lib/ia/useContas'
import type { BackgroundStyle } from '@/lib/brand/types'

const ACCENT_PRESETS = [
  { hex: '#7b2eff', name: 'Violeta SF' },
  { hex: '#00b896', name: 'Menta' },
  { hex: '#2f6bff', name: 'Azul' },
  { hex: '#c2603f', name: 'Terracota' },
  { hex: '#b08423', name: 'Ocre' },
  { hex: '#0d0d10', name: 'Grafite' },
]

const BACKGROUNDS: { id: BackgroundStyle; label: string; hint: string }[] = [
  { id: 'dots', label: 'Pontos', hint: 'Textura discreta' },
  { id: 'grid', label: 'Grade', hint: 'Linhas finas' },
  { id: 'plain', label: 'Liso', hint: 'Sem textura' },
  { id: 'image', label: 'Imagem', hint: 'Sua foto, com véu' },
]

export default function PersonalizacaoPage() {
  const { brand, update, reset, save } = useBrand()
  const logoInput = useRef<HTMLInputElement>(null)
  const bgInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const { contas, disponivel, carregando } = useContasCerebro()
  const contaAtiva = contas.find((c) => c.slug === brand.accountId)

  /** Trocar de conta troca a marca E o cérebro que responde na IA. */
  function trocarConta(slug: string) {
    const c = contas.find((x) => x.slug === slug)
    if (!c) return
    update({ accountId: c.slug, name: c.nome, ...(c.accent ? { accent: c.accent } : {}) })
    toast.success(`Conta ativa: ${c.nome}`)
  }

  async function onLogo(file?: File) {
    if (!file) return
    setBusy(true)
    try {
      const dataUrl = await imageToDataUrl(file, { maxDim: 256, format: 'png' })
      update({ logo: dataUrl })
      toast.success('Logo atualizado')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Falha ao processar imagem')
    } finally {
      setBusy(false)
    }
  }

  async function onBgImage(file?: File) {
    if (!file) return
    setBusy(true)
    try {
      const dataUrl = await imageToDataUrl(file, { maxDim: 1600, format: 'jpeg', quality: 0.8 })
      update({ backgroundImage: dataUrl, background: 'image' })
      toast.success('Fundo atualizado')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Falha ao processar imagem')
    } finally {
      setBusy(false)
    }
  }

  async function salvar() {
    setSalvando(true)
    try {
      await save()
      toast.success('Identidade salva e confirmada no restaurante.')
    } catch {
      toast.error('Não foi possível salvar. Verifique a conexão e seu acesso de administrador.')
    } finally {
      setSalvando(false)
    }
  }

  const corValida = /^#[0-9a-fA-F]{6}$/.test(brand.accent) ? brand.accent : '#7b2eff'
  const presetAtivo = ACCENT_PRESETS.some((p) => p.hex.toLowerCase() === brand.accent.toLowerCase())

  return (
    <div className="pz-pagina">
      <header className="page-header">
        <div>
          <span className="rotulo">White-label</span>
          <h1 className="page-title">Identidade da casa</h1>
          <p className="page-sub">Nome, logo, cor e fundo da conta. A IA também muda junto com a conta ativa.</p>
        </div>
        <div className="pz-acoes">
          <button onClick={() => { reset(); toast.success('Prévia restaurada. Salve para aplicar ao restaurante.') }} className="btn btn-ghost">
            <RotateCcw size={15} /> Restaurar padrão
          </button>
          <button className="btn btn-primary" disabled={salvando || busy} onClick={salvar}>
            <Check size={16} /> {salvando ? 'Salvando…' : 'Salvar identidade'}
          </button>
        </div>
      </header>

      <p className="pz-aviso">As mudanças aparecem na hora como prévia. <strong>Salve</strong> para aplicar em todos os dispositivos.</p>

      <div className="pz-grade">
        <div className="pz-controles">
          {/* Conta ativa + cérebro */}
          <section className="cartao pz-secao">
            <header>
              <span className="pz-icone"><Brain size={16} /></span>
              <div>
                <h2>Conta ativa</h2>
                <p>Define a marca e o cérebro que a IA usa para responder.</p>
              </div>
            </header>
            {carregando ? (
              <p className="pz-dica">Consultando restaurante…</p>
            ) : !disponivel ? (
              <p className="pz-dica">Não foi possível consultar o restaurante. Verifique a conexão e atualize a página.</p>
            ) : (
              <>
                <select className="field" value={brand.accountId} onChange={(e) => trocarConta(e.target.value)} aria-label="Conta ativa">
                  {!contaAtiva && <option value={brand.accountId}>{brand.accountId} (sem cérebro)</option>}
                  {contas.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.nome} · {c.slug}</option>
                  ))}
                </select>
                {contaAtiva && (contaAtiva.iaNome || contaAtiva.segmento || contaAtiva.plano) && (
                  <div className="pz-selos">
                    {contaAtiva.iaNome && <span className="badge badge-purple">IA {contaAtiva.iaNome}</span>}
                    {contaAtiva.segmento && <span className="badge">{contaAtiva.segmento}</span>}
                    {contaAtiva.plano && <span className="badge">Plano {contaAtiva.plano}</span>}
                  </div>
                )}
                {contaAtiva?.iaTom && <p className="pz-dica">Tom de voz: {contaAtiva.iaTom}</p>}
              </>
            )}
          </section>

          {/* Nome + logo */}
          <section className="cartao pz-secao">
            <header>
              <div>
                <h2>Nome e logo</h2>
                <p>Aparecem no cabeçalho de todas as telas, no lugar de “SmartFood”.</p>
              </div>
            </header>
            <div className="form-row">
              <label className="label" htmlFor="pz-nome">Nome do restaurante</label>
              <input id="pz-nome" className="field" value={brand.name} maxLength={28} onChange={(e) => update({ name: e.target.value })} placeholder="Nome do restaurante" />
            </div>
            <div className="pz-logo">
              <span className="pz-logo-quadro"><BrandLogo size={56} radius={12} /></span>
              <div className="pz-logo-txt">
                <strong>{brand.logo ? 'Logo próprio' : 'Monograma padrão'}</strong>
                <small>PNG com fundo transparente fica melhor. Redimensionamos sozinhos.</small>
              </div>
              <div className="pz-logo-botoes">
                <button className="btn btn-ghost btn-sm" onClick={() => logoInput.current?.click()} disabled={busy}>
                  <Upload size={14} /> {brand.logo ? 'Trocar' : 'Enviar logo'}
                </button>
                {brand.logo && (
                  <button className="btn btn-quiet btn-sm" onClick={() => update({ logo: null })}>
                    <Trash2 size={14} /> Remover
                  </button>
                )}
              </div>
              <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => onLogo(e.target.files?.[0])} />
            </div>
          </section>

          {/* Cor */}
          <section className="cartao pz-secao">
            <header>
              <div>
                <h2>Cor de acento</h2>
                <p>Usada com parcimônia: destaques, foco, marcadores. Botões principais seguem em grafite.</p>
              </div>
            </header>
            <div className="pz-cores" role="radiogroup" aria-label="Cor de acento">
              {ACCENT_PRESETS.map((p) => {
                const active = brand.accent.toLowerCase() === p.hex.toLowerCase()
                return (
                  <button
                    key={p.hex}
                    role="radio"
                    aria-checked={active}
                    onClick={() => update({ accent: p.hex })}
                    className={`pz-cor ${active ? 'ativo' : ''}`}
                    title={p.name}
                  >
                    <span style={{ background: p.hex }}>{active && <Check size={15} style={{ color: readableOn(p.hex) }} />}</span>
                    <small>{p.name}</small>
                  </button>
                )
              })}
              <label className={`pz-cor ${presetAtivo ? '' : 'ativo'}`} title="Cor personalizada">
                <span className="pz-cor-livre" style={{ background: presetAtivo ? undefined : corValida }}>
                  <input type="color" value={corValida} onChange={(e) => update({ accent: e.target.value })} aria-label="Escolher cor personalizada" />
                </span>
                <small className="num">{presetAtivo ? 'Outra' : corValida.toUpperCase()}</small>
              </label>
            </div>
          </section>

          {/* Fundo */}
          <section className="cartao pz-secao">
            <header>
              <div>
                <h2>Plano de fundo</h2>
                <p>Nas telas de trabalho da gestão. Discreto: o conteúdo vem primeiro.</p>
              </div>
            </header>
            <div className="pz-fundos">
              {BACKGROUNDS.map((b) => {
                const active = brand.background === b.id
                return (
                  <button
                    key={b.id}
                    onClick={() => {
                      if (b.id === 'image' && !brand.backgroundImage) { bgInput.current?.click(); return }
                      update({ background: b.id })
                    }}
                    className={`pz-fundo ${active ? 'ativo' : ''}`}
                    aria-pressed={active}
                  >
                    <span
                      className={`pz-amostra fundo-${b.id}`}
                      aria-hidden
                      style={b.id === 'image' && brand.backgroundImage ? { backgroundImage: `url(${brand.backgroundImage})` } : undefined}
                    >
                      {b.id === 'image' && !brand.backgroundImage && <ImagePlus size={18} />}
                    </span>
                    <strong>{b.label}</strong>
                    <small>{b.hint}</small>
                  </button>
                )
              })}
            </div>
            {brand.background === 'image' && (
              <div className="pz-logo-botoes">
                <button className="btn btn-ghost btn-sm" onClick={() => bgInput.current?.click()} disabled={busy}>
                  <Upload size={14} /> Trocar imagem
                </button>
                {brand.backgroundImage && (
                  <button className="btn btn-quiet btn-sm" onClick={() => update({ backgroundImage: null, background: 'dots' })}>
                    <Trash2 size={14} /> Remover imagem
                  </button>
                )}
              </div>
            )}
            <input ref={bgInput} type="file" accept="image/*" hidden onChange={(e) => onBgImage(e.target.files?.[0])} />
          </section>
        </div>

        {/* Prévia ao vivo */}
        <aside className="pz-previa" aria-label="Pré-visualização">
          <span className="rotulo">Pré-visualização</span>
          <div className={`pz-palco fundo-${brand.background}`} style={brand.background === 'image' && brand.backgroundImage ? { backgroundImage: `linear-gradient(rgba(243,241,236,.86), rgba(243,241,236,.86)), url(${brand.backgroundImage})` } : undefined}>
            <div className="pz-mini-topo">
              <BrandLogo size={30} radius={8} />
              <strong>{brand.name || 'Sua marca'}</strong>
              <span className="pz-mini-ponto" />
            </div>
            <div className="pz-mini-corpo">
              <span className="rotulo">Visão geral</span>
              <h3>Boa tarde, equipe.</h3>
              <div className="pz-mini-kpis">
                <div><small>Pedidos hoje</small><b className="num">42</b></div>
                <div><small>Na cozinha</small><b className="num">7</b></div>
              </div>
              <div className="pz-mini-botoes">
                <span className="btn btn-primary btn-sm">Ação principal <ArrowRight size={14} /></span>
                <span className="btn btn-accent btn-sm">Destaque</span>
              </div>
              <div className="pz-mini-linha"><span className="badge badge-purple">Em preparo</span><span className="pz-mini-barra"><i /></span></div>
            </div>
          </div>
          <p className="pz-dica">O acento colore marcadores, foco e destaques em todas as telas da conta.</p>
        </aside>
      </div>
    </div>
  )
}
