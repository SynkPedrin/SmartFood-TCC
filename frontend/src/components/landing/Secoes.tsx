'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { daEquipe } from '@/lib/site'
import { miniaturaUrl } from '@/lib/imagem'
import {
  ArrowUpRight, BellRing, Boxes, BrainCircuit, ChefHat, Cloud, Database, LayoutDashboard, QrCode, Radio, ServerCog,
  ShieldCheck, Smartphone, Sparkles,
} from 'lucide-react'
import { VideoGradiente } from '@/components/marca/VideoGradiente'
import { MascoteIA } from '@/components/MascoteIA'
import { Palavras } from './Palavras'
import { brl, useVitrine } from './dados'
import { gsap, ScrollTrigger, useGsap } from './movimento'

/* ─── Cabeça de seção: índice + rótulo + régua ─────────────────── */
function CabecaSecao({ indice, rotulo }: { indice: string; rotulo: string }) {
  return (
    <div className="lp-cabeca">
      <span className="lp-cabeca-indice">{indice}</span>
      <span className="rotulo menta">{rotulo}</span>
      <span className="lp-cabeca-regua" data-reveal="rule" aria-hidden />
    </div>
  )
}

/* ═══ 01 · Manifesto ═══════════════════════════════════════════════ */
const CRENCA = 'Um pedido. Três telas. Nenhum papel no caminho.'

/**
 * Captura real de uma tela do sistema publicado (4K em public/images/telas/),
 * com uma versão de 1280 px para telas comuns: o navegador escolhe pelo tamanho.
 */
function Tela({ nome, alt, tamanhos, className, ...resto }: { nome: string; alt: string; tamanhos: string; className?: string } & React.ImgHTMLAttributes<HTMLImageElement>) {
  const base = `/images/telas/${nome}`
  const largura = nome.startsWith('amb') ? 3840 : 2160
  return (
    <img
      {...resto}
      className={className}
      src={`${base}-1280.webp`}
      srcSet={`${base}-1280.webp 1280w, ${base}.webp ${largura}w`}
      sizes={tamanhos}
      alt={alt}
      loading="lazy"
      decoding="async"
    />
  )
}

const pilares = [
  { material: 'Mesa', palavra: 'Escolha', verbo: 'sem esperar', tela: 'pilar-mesa', alt: 'Cardápio do SmartFood aberto no celular do cliente, na mesa 1' },
  { material: 'Cozinha', palavra: 'Prepare', verbo: 'na ordem certa', tela: 'pilar-cozinha', alt: 'Tela da cozinha com os pedidos novos, em preparo e prontos' },
  { material: 'Gestão', palavra: 'Decida', verbo: 'com dados', tela: 'pilar-gestao', alt: 'Visão geral da gestão com receita, ticket médio, ocupação e pedidos em andamento' },
] as const

export function Manifesto() {
  const raiz = useRef<HTMLElement>(null)

  useGsap(() => {
    const q = gsap.utils.selector(raiz)
    gsap.fromTo(q('[data-crenca] [data-acende]'), { opacity: 0.18 }, {
      opacity: 1, stagger: 0.1, ease: 'none',
      scrollTrigger: { trigger: q('[data-crenca]')[0], start: 'top 82%', end: 'bottom 50%', scrub: 0.6 },
    })
    q('[data-pilar]').forEach((el: HTMLElement, i: number) => {
      gsap.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, {
        clipPath: 'inset(0% 0% 0% 0%)', duration: 1.6, ease: 'power4.inOut', delay: i * 0.12,
        scrollTrigger: { trigger: q('[data-pilares]')[0], start: 'top 80%', once: true },
      })
      const midia = el.querySelector('[data-pilar-midia]')
      // Só escala: deslocar a captura deixaria uma faixa vazia na borda do quadro.
      if (midia) gsap.fromTo(midia, { scale: 1.08 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } })
    })
  }, raiz)

  const palavras = CRENCA.split(' ')

  return (
    <section ref={raiz} id="produto" className="lp-secao" aria-labelledby="lp-manifesto">
      <div className="lp-container">
        <CabecaSecao indice="01" rotulo="O problema" />

        <h2 id="lp-manifesto" className="lp-display lp-manifesto-titulo">
          <span className="lp-fino" data-reveal="words"><Palavras texto="Restaurante não para." /></span>
          <span className="lp-forte" data-reveal="words" data-reveal-delay="0.15">
            <Palavras texto="O sistema também não." destaque={(p) => (p === 'também' ? 't-serif' : undefined)} />
          </span>
        </h2>

        <div className="lp-manifesto-grade">
          <p className="lp-lead" data-reveal="fade">
            Comanda de papel se perde, pedido gritado chega errado e o dono só descobre o que vendeu no fim do mês.
          </p>
          <p className="lp-lead lp-apagado" data-reveal="fade" data-reveal-delay="0.1">
            O SmartFood coloca mesa, cozinha e gestão no mesmo fluxo: o pedido nasce no celular do cliente, aparece na
            hora na tela da cozinha e vira número no painel de quem administra.
          </p>
        </div>

        <p className="lp-crenca" data-crenca>
          {palavras.map((w, i) => (
            <span key={i}>
              <span data-acende className={w === 'Nenhum' ? 't-serif' : undefined}>{w}</span>
              {i < palavras.length - 1 ? ' ' : null}
            </span>
          ))}
        </p>

        <ul className="lp-pilares" data-pilares>
          {pilares.map((p, i) => (
            <li key={p.material} className="lp-pilar">
              <div className="lp-pilar-quadro" data-pilar>
                <Tela data-pilar-midia className="lp-pilar-midia lp-tela" nome={p.tela} alt={p.alt} tamanhos="(max-width: 900px) 33vw, 30vw" />
                <span className="lp-pilar-tag">0{i + 1} · {p.material}</span>
              </div>
              <p className="lp-pilar-texto">
                <strong>{p.palavra}</strong> <span className="t-serif">{p.verbo}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ═══ Vitrine: pratos reais do cardápio, em loop ═══════════════════ */
export function Vitrine() {
  const { data } = useVitrine()
  const pratos = data?.pratos ?? []
  if (!pratos.length) return null
  const fila = [...pratos, ...pratos]
  return (
    <section className="lp-vitrine" aria-label="Pratos do cardápio">
      <div className="lp-vitrine-trilho">
        {fila.map((p, i) => (
          <figure key={i} className="lp-prato" aria-hidden={i >= pratos.length}>
            <img src={miniaturaUrl(p.foto)} alt={i < pratos.length ? p.nome : ''} loading="lazy" />
            <figcaption>
              <span>{p.nome}</span>
              {p.preco ? <span className="num">{brl(p.preco)}</span> : null}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}

/* ═══ 02 · Como funciona (etapas com índice fixo) ══════════════════ */
const etapas = [
  { icone: QrCode, tag: 'QR code', titulo: 'O cliente escaneia a mesa', texto: 'Sem app e sem cadastro: o cardápio abre no celular, com foto, descrição e preço de cada prato.' },
  { icone: Smartphone, tag: 'Preço congelado', titulo: 'Monta o pedido e envia', texto: 'Observação por item ("sem cebola"), revisão da sacola e envio. O preço de cada item é gravado no momento do pedido.' },
  { icone: Radio, tag: 'WebSocket', titulo: 'A cozinha recebe na hora', texto: 'O aviso chega pela conexão ao vivo. A fila se organiza em novos, em preparo e prontos, com o tempo de espera de cada mesa.' },
  { icone: LayoutDashboard, tag: 'Ao vivo', titulo: 'A mesa acompanha, a gestão enxerga', texto: 'O status volta para o celular do cliente. Faturamento, ticket médio e ocupação do salão se atualizam sozinhos.' },
]

export function Fluxo() {
  const raiz = useRef<HTMLElement>(null)
  const [ativa, setAtiva] = useState(0)

  useGsap(() => {
    const q = gsap.utils.selector(raiz)
    q('[data-etapa]').forEach((el: HTMLElement, i: number) => {
      ScrollTrigger.create({ trigger: el, start: 'top 55%', end: 'bottom 55%', onToggle: (s) => s.isActive && setAtiva(i) })
      gsap.fromTo(el, { opacity: 0.25 }, { opacity: 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 80%', end: 'top 50%', scrub: true } })
    })
  }, raiz)

  return (
    <section ref={raiz} id="fluxo" className="lp-secao" aria-labelledby="lp-fluxo">
      <div className="lp-container">
        <CabecaSecao indice="02" rotulo="Como funciona" />
        <div className="lp-fluxo">
          <div className="lp-fluxo-fixo">
            <h2 id="lp-fluxo" className="lp-h2" data-reveal="words">
              <Palavras texto="Do QR code ao prato na mesa." destaque={(p) => (p === 'prato' ? 't-serif' : undefined)} />
            </h2>
            <div className="lp-fluxo-contador" aria-hidden>
              <span className="lp-fluxo-num num">0{ativa + 1}</span>
              <span className="lp-fluxo-total">/ 0{etapas.length}</span>
            </div>
            <div className="lp-fluxo-barra" aria-hidden><i style={{ transform: `scaleX(${(ativa + 1) / etapas.length})` }} /></div>
          </div>
          <ol className="lp-fluxo-etapas">
            {etapas.map((e, i) => (
              <li key={e.titulo} className="lp-etapa" data-etapa data-ativa={ativa === i}>
                <div className="lp-etapa-topo">
                  <span className="lp-etapa-icone"><e.icone size={20} strokeWidth={1.6} /></span>
                  <span className="lp-etapa-tag">{e.tag}</span>
                </div>
                <h3>{e.titulo}</h3>
                <p>{e.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

/* ═══ 03 · Três ambientes (abrem o sistema de verdade) ═════════════ */
export function Ambientes() {
  return (
    <section className="lp-secao lp-secao-curta" aria-labelledby="lp-ambientes">
      <div className="lp-container">
        <CabecaSecao indice="03" rotulo="Três ambientes" />
        <h2 id="lp-ambientes" className="lp-h2 lp-ambientes-titulo" data-reveal="words">
          <Palavras texto="Cada pessoa no seu ritmo, todas no mesmo pedido." destaque={(p) => (p === 'mesmo' ? 't-serif' : undefined)} />
        </h2>
        <div className="lp-ambientes">
          <Link href="/totem" className="lp-amb" data-reveal="fade">
            <div className="lp-amb-midia">
              <Tela nome="amb-mesa" alt="Cardápio digital do SmartFood com fotos, preços e o pedido da mesa" tamanhos="(max-width: 900px) 100vw, 33vw" />
            </div>
            <div className="lp-amb-corpo">
              <span className="lp-amb-papel"><Smartphone size={15} /> Para quem senta à mesa</span>
              <h3>Cardápio digital</h3>
              <p>Fotos, sacola, observações e acompanhamento do pedido em tempo real.</p>
              <span className="lp-amb-link">Abrir o cardápio <ArrowUpRight size={16} /></span>
            </div>
          </Link>
          <Link href={daEquipe("/cozinha")} className="lp-amb" data-reveal="fade" data-reveal-delay="0.08">
            <div className="lp-amb-midia">
              <Tela nome="amb-cozinha" alt="Fila da cozinha ao vivo, com tempo de cada mesa e pedido atrasado destacado" tamanhos="(max-width: 900px) 100vw, 33vw" />
            </div>
            <div className="lp-amb-corpo">
              <span className="lp-amb-papel"><ChefHat size={15} /> Para a cozinha</span>
              <h3>Fila ao vivo</h3>
              <p>Novos, em preparo e prontos, com o tempo de cada mesa e um toque para avançar.</p>
              <span className="lp-amb-link">Abrir a cozinha <ArrowUpRight size={16} /></span>
            </div>
          </Link>
          <Link href={daEquipe("/entrar")} className="lp-amb" data-reveal="fade" data-reveal-delay="0.16">
            <div className="lp-amb-midia">
              <Tela nome="amb-gestao" alt="Assistente de IA da gestão respondendo com o histórico de vendas do restaurante" tamanhos="(max-width: 900px) 100vw, 33vw" />
              <span className="lp-amb-selo"><BrainCircuit size={14} /> Assistente IA incluso</span>
            </div>
            <div className="lp-amb-corpo">
              <span className="lp-amb-papel"><LayoutDashboard size={15} /> Para a gestão</span>
              <h3>Painel do gestor</h3>
              <p>Cardápio, salão, histórico, números do dia e uma IA que responde com os dados da casa.</p>
              <span className="lp-amb-link">Entrar na gestão <ArrowUpRight size={16} /></span>
            </div>
          </Link>
        </div>
      </div>
    </section>
  )
}

/* ═══ 04 · IA ══════════════════════════════════════════════════════ */
const conversa = [
  { quem: 'voce', texto: 'Qual mesa está esperando há mais tempo?' },
  { quem: 'ia', texto: 'A mesa 7. O pedido #81 está há 18 min em preparo, acima dos 12 min previstos. Vale priorizar e avisar a mesa.' },
  { quem: 'voce', texto: 'Sugira uma promoção para a sobremesa.' },
  { quem: 'ia', texto: 'Sorvete a R$ 9,90 para quem pedir um combo depois das 14h: é o horário com mais mesas livres hoje.' },
] as const

const recursos = [
  { icone: BrainCircuit, titulo: 'Cérebro por restaurante', texto: 'Identidade, regras e memória de cada casa num vault de notas, isolado por conta.' },
  { icone: ShieldCheck, titulo: 'Roda na máquina da casa', texto: 'Modelo local com Ollama: os dados do restaurante não saem do servidor.' },
  { icone: Sparkles, titulo: 'Responde com o banco', texto: 'Preço, disponibilidade e pedidos vêm do banco a cada pergunta. Em conflito, vale o banco.' },
  { icone: BellRing, titulo: 'Pontos de atenção', texto: 'Diagnóstico da operação por regras: atrasos, mesas esquecidas, pedidos prontos parados.' },
]

export function Inteligencia() {
  const raiz = useRef<HTMLElement>(null)
  useGsap(() => {
    const q = gsap.utils.selector(raiz)
    gsap.fromTo(q('[data-msg]'), { opacity: 0, y: 18, scale: 0.98 }, {
      opacity: 1, y: 0, scale: 1, duration: 0.9, ease: 'expo.out', stagger: 0.55,
      scrollTrigger: { trigger: q('[data-chat]')[0], start: 'top 70%', once: true },
    })
  }, raiz)

  return (
    <section ref={raiz} id="ia" className="lp-secao" aria-labelledby="lp-ia">
      <div className="lp-container">
        <CabecaSecao indice="04" rotulo="Inteligência artificial" />
        <div className="lp-ia">
          <div className="lp-ia-texto">
            <h2 id="lp-ia" className="lp-h2" data-reveal="words">
              <Palavras texto="Pergunte. Ela responde com os dados da casa." destaque={(p) => (p === 'responde' ? 't-serif' : undefined)} />
            </h2>
            <p className="lp-lead lp-apagado" data-reveal="fade">
              Um assistente para o gestor e outro para o cliente no totem. Os dois leem o cardápio, o salão e a fila
              da cozinha no momento da pergunta, e nunca inventam prato ou preço.
            </p>
            <ul className="lp-recursos">
              {recursos.map((r, i) => (
                <li key={r.titulo} data-reveal="fade" data-reveal-delay={i * 0.06}>
                  <r.icone size={18} strokeWidth={1.6} />
                  <div>
                    <strong>{r.titulo}</strong>
                    <span>{r.texto}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="lp-ia-palco" data-reveal="mask">
            <VideoGradiente />
            <div className="lp-chat" data-chat>
              <div className="lp-chat-topo">
                <MascoteIA tamanho={30} />
                <div>
                  <strong>Assistente SmartFood</strong>
                  <span><i /> com os dados de agora</span>
                </div>
              </div>
              {conversa.map((m, i) => (
                <p key={i} className={`lp-msg ${m.quem}`} data-msg>{m.texto}</p>
              ))}
              <span className="lp-chat-nota">Exemplo ilustrativo de conversa</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ═══ 05 · Números (contados do banco, ao vivo) ════════════════════ */
function Contador({ valor }: { valor: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [mostrado, setMostrado] = useState(valor)
  const [animado, setAnimado] = useState(false)
  useGsap(() => {
    const obj = { v: 0 }
    setAnimado(true)
    setMostrado(0)
    gsap.to(obj, {
      v: valor, duration: 1.8, ease: 'power3.out',
      scrollTrigger: { trigger: ref.current, start: 'top 85%', once: true },
      onUpdate: () => setMostrado(Math.round(obj.v)),
    })
  }, ref, [valor])
  return <span ref={ref} className="num">{animado ? mostrado : valor}</span>
}

export function Numeros() {
  const { data } = useVitrine()
  const itens = [
    { v: data?.produtos ?? 0, rotulo: 'pratos no cardápio, todos com foto' },
    { v: data?.categorias ?? 0, rotulo: 'categorias organizando o menu' },
    { v: data?.mesas ?? 0, rotulo: 'mesas com QR code próprio' },
    { v: 4, rotulo: 'etapas por pedido, sem pular nem voltar' },
  ]
  return (
    <section className="lp-secao lp-secao-curta" aria-label="Números do sistema">
      <div className="lp-container">
        <div className="lp-numeros">
          {itens.map((n, i) => (
            <div key={i} className="lp-numero" data-reveal="fade" data-reveal-delay={i * 0.07}>
              <span className="lp-numero-v"><Contador valor={n.v} /></span>
              <span className="lp-numero-r">{n.rotulo}</span>
            </div>
          ))}
        </div>
        <p className="lp-numeros-nota">
          <span className={`lp-vivo ${data?.aoVivo ? '' : 'off'}`}><i /></span>
          {data?.aoVivo ? 'Contados agora, direto do banco de dados.' : 'Valores de referência: a API não respondeu.'}
        </p>
      </div>
    </section>
  )
}

/* ═══ 06 · Tecnologia ══════════════════════════════════════════════ */
const pilha = [
  {
    icone: Boxes, nome: 'Next.js 15 · TypeScript', papel: 'Front-end',
    texto: 'App Router, rotas de servidor e TanStack Query para cache e revalidação. Os dois sites, mesas e equipe, saem do mesmo código.',
    porque: 'As rotas de servidor guardam a chave da IA longe do navegador, e um só código atende cliente, cozinha e gestão.',
  },
  {
    icone: ServerCog, nome: 'Django 5.2 · DRF', papel: 'API',
    texto: 'API REST v1 documentada em OpenAPI (Swagger e ReDoc), token com validade de 24 h e permissões por papel.',
    porque: 'As regras ficam no servidor: estados do pedido, preço congelado e mesa valem para qualquer tela ou cliente da API.',
  },
  {
    icone: Database, nome: 'PostgreSQL · Neon', papel: 'Banco de dados',
    texto: 'PostgreSQL gerenciado na nuvem, com migrations versionadas pelo Django e chaves que protegem o histórico.',
    porque: 'Pedido e itens exigem transação e integridade: grava tudo ou nada, e venda passada nunca perde a referência.',
  },
  {
    icone: BrainCircuit, nome: 'Claude Sonnet 5.5', papel: 'Inteligência artificial',
    texto: 'Assistente da gestão e Chef IA do totem, com o cérebro da conta e os dados do banco no prompt. Ollama e Groq de contingência.',
    porque: 'Responde em segundos sem depender de máquina ligada; perguntas de número saem direto do banco, sem erro de conta.',
  },
  {
    icone: Radio, nome: 'Pulso + WebSocket', papel: 'Tempo real',
    texto: 'Django Channels onde há servidor ASGI; na nuvem, cada tela confere a cada 2,5 s o que mudou e relê só essa parte.',
    porque: 'O aviso é curto e o dado vem da API: o banco é a única fonte da verdade e nenhuma tela fica dessincronizada.',
  },
  {
    icone: Cloud, nome: 'Vercel · Docker', papel: 'Infraestrutura',
    texto: 'Três projetos na Vercel (mesas, equipe e a API Django como função Python), com HTTPS. Docker Compose para servidor próprio.',
    porque: 'O sistema fica no ar sem nenhum computador ligado, e a mesma base sobe com um comando em qualquer servidor.',
  },
]

const estados = ['Recebido', 'Preparando', 'Pronto', 'Entregue']

export function Tecnologia() {
  return (
    <section id="tecnologia" className="lp-secao" aria-labelledby="lp-tec">
      <div className="lp-container">
        <CabecaSecao indice="05" rotulo="Tecnologia" />
        <h2 id="lp-tec" className="lp-h2 lp-tec-titulo" data-reveal="words">
          <Palavras texto="Engenharia de verdade por trás de cada pedido." destaque={(p) => (p === 'verdade' ? 't-serif' : undefined)} />
        </h2>

        <div className="lp-estados" data-reveal="fade" aria-label="Máquina de estados do pedido">
          <span className="lp-estados-rotulo">Máquina de estados do pedido</span>
          <ol>
            {estados.map((e, i) => (
              <li key={e}>
                <span className="lp-estado">{e}</span>
                {i < estados.length - 1 && <span className="lp-estado-seta" aria-hidden />}
              </li>
            ))}
          </ol>
          <span className="lp-estados-nota">Sem pular etapa, sem voltar, sem cancelar depois de pronto. Validado no servidor.</span>
        </div>

        {/* A grade inteira surge de uma vez: itens revelados um a um deixavam buracos cinza. */}
        <ul className="lp-pilha" data-reveal="fade">
          {pilha.map((t) => (
            <li key={t.nome} className="lp-tec">
              <div className="lp-tec-topo">
                <t.icone size={20} strokeWidth={1.5} />
                <span>{t.papel}</span>
              </div>
              <h3>{t.nome}</h3>
              <p>{t.texto}</p>
              <p className="lp-tec-porque"><span>Por quê</span>{t.porque}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
