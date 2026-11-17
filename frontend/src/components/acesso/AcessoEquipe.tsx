'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import axios from 'axios'
import { ArrowRight, ArrowUpRight, ChefHat, Eye, EyeOff, LayoutDashboard, Loader2, Lock } from 'lucide-react'
import { VideoGradiente } from '@/components/marca/VideoGradiente'
import { SFMark } from '@/components/marca/SFMark'
import { useAuth } from '@/lib/auth/AuthContext'
import { useBrand } from '@/lib/brand/BrandContext'
import { usePulso } from '@/lib/salao/usePulso'
import { MODO_SITE } from '@/lib/site'

type Posto = 'gestao' | 'cozinha'

const postos: { id: Posto; icone: typeof ChefHat; nome: string; detalhe: string }[] = [
  { id: 'gestao', icone: LayoutDashboard, nome: 'Gestão', detalhe: 'Cardápio, salão, números e IA' },
  { id: 'cozinha', icone: ChefHat, nome: 'Cozinha', detalhe: 'Fila ao vivo, sem senha' },
]

/**
 * Entrada da equipe: a pessoa escolhe o posto de trabalho. A cozinha abre
 * direto (monitor fixo, sem login); a gestão pede usuário e senha.
 * É a tela de /entrar e também a raiz do site da equipe (/equipe).
 */
export function AcessoEquipe({ destino = '/admin' }: { destino?: string }) {
  const { entrar, usuario } = useAuth()
  const { brand } = useBrand()
  const router = useRouter()
  const pulso = usePulso()

  const [posto, setPosto] = useState<Posto>(destino.startsWith('/cozinha') ? 'cozinha' : 'gestao')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [verSenha, setVerSenha] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (enviando) return
    setErro('')
    setEnviando(true)
    try {
      await entrar(username.trim(), password)
      router.replace(destino.startsWith('/cozinha') ? '/admin' : destino)
    } catch (err) {
      // Sem resposta do servidor é rede, não senha errada: dizer "verifique a
      // senha" nesse caso manda a pessoa procurar o problema no lugar errado.
      if (axios.isAxiosError(err) && !err.response) {
        setErro('Não consegui falar com o servidor. Verifique se a API está no ar.')
      } else {
        const detalhe = axios.isAxiosError(err) ? err.response?.data?.detail : null
        setErro(detalhe || 'Usuário ou senha não conferem.')
      }
      setEnviando(false)
    }
  }

  const p = pulso.data

  return (
    <main className="acesso">
      {/* ── Lado da marca: vídeo + manifesto + pulso real da casa ── */}
      <section className="acesso-marca" aria-label={brand.name}>
        <VideoGradiente />
        <div className="acesso-marca-conteudo">
          <Link href={MODO_SITE === 'completo' ? '/' : '/equipe'} className="acesso-logo">
            <SFMark size={34} />
            <span>{brand.name}</span>
          </Link>

          <h1 className="acesso-titulo">
            <span className="t-thin">A casa toda,</span>
            <span>
              em <em className="t-serif">um só</em> fluxo.
            </span>
          </h1>

          <div className="acesso-pulso" aria-live="polite">
            {p ? (
              <>
                <span className="acesso-ao-vivo"><i /> Agora no salão</span>
                <dl>
                  <div>
                    <dt>Na cozinha</dt>
                    <dd className="num">{p.naCozinha}</dd>
                  </div>
                  <div>
                    <dt>Prontos</dt>
                    <dd className="num">{p.prontos}</dd>
                  </div>
                  <div>
                    <dt>Mesas ocupadas</dt>
                    <dd className="num">
                      {p.mesasOcupadas}
                      <small>/{p.mesasTotal}</small>
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <span className="acesso-ao-vivo off">Mesa, cozinha e gestão conectadas</span>
            )}
          </div>
        </div>
      </section>

      {/* ── Lado do acesso ── */}
      <section className="acesso-painel">
        <div className="acesso-caixa">
          <header>
            <span className="rotulo">Área da equipe</span>
            <h2>Como você vai trabalhar hoje?</h2>
          </header>

          <div className="acesso-postos" role="radiogroup" aria-label="Posto de trabalho">
            {postos.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={posto === o.id}
                className={`acesso-posto ${posto === o.id ? 'ativo' : ''}`}
                onClick={() => { setPosto(o.id); setErro('') }}
              >
                <o.icone size={20} strokeWidth={1.7} />
                <strong>{o.nome}</strong>
                <small>{o.detalhe}</small>
                <span className="acesso-posto-marca" aria-hidden />
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {posto === 'gestao' ? (
              usuario ? (
                <motion.div key="logado" className="acesso-form" {...troca}>
                  <p className="acesso-sessao">
                    Sessão aberta como <strong>{usuario.first_name || usuario.username}</strong>.
                  </p>
                  <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => router.push(destino.startsWith('/cozinha') ? '/admin' : destino)}>
                    Continuar para a gestão <ArrowRight size={17} />
                  </button>
                </motion.div>
              ) : (
                <motion.form key="gestao" onSubmit={enviar} className="acesso-form" {...troca}>
                  <label className="acesso-campo">
                    <span>Usuário</span>
                    <input
                      className="field"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      autoFocus
                      required
                    />
                  </label>
                  <label className="acesso-campo">
                    <span>Senha</span>
                    <span className="acesso-senha">
                      <input
                        className="field"
                        type={verSenha ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyUp={(e) => setCapsLock(e.getModifierState?.('CapsLock') ?? false)}
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        className="acesso-olho"
                        onClick={() => setVerSenha((v) => !v)}
                        aria-label={verSenha ? 'Ocultar senha' : 'Mostrar senha'}
                        title={verSenha ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {verSenha ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                    {capsLock && <small className="acesso-aviso">Caps Lock ligado</small>}
                  </label>

                  {erro && <p className="acesso-erro" role="alert">{erro}</p>}

                  <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={enviando}>
                    {enviando ? <Loader2 size={17} className="spin" /> : <Lock size={16} />}
                    {enviando ? 'Entrando…' : 'Entrar na gestão'}
                  </button>
                </motion.form>
              )
            ) : (
              <motion.div key="cozinha" className="acesso-form" {...troca}>
                <p className="acesso-sessao">
                  A cozinha fica num monitor fixo e não pede senha. Ela só vê a fila e avança as etapas; cancelar e
                  editar continuam com a gestão.
                </p>
                <Link href="/cozinha" className="btn btn-primary btn-lg btn-block">
                  Abrir a cozinha <ArrowRight size={17} />
                </Link>
              </motion.div>
            )}
          </AnimatePresence>

          <footer className="acesso-rodape">
            {MODO_SITE === 'equipe' ? (
              <span>{brand.name} · equipe</span>
            ) : (
              <Link href="/totem">
                Veio fazer um pedido? <strong>Abrir o cardápio</strong> <ArrowUpRight size={14} />
              </Link>
            )}
          </footer>
        </div>
      </section>
    </main>
  )
}

const troca = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] as const },
}
