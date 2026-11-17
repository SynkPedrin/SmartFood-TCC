'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth/AuthContext'

/**
 * Guarda de rota da área interna. Enquanto a sessão está sendo verificada
 * mostra o esqueleto da gestão; sem sessão manda para /entrar guardando
 * para onde voltar.
 *
 * A proteção séria é a da API: aqui é só para não exibir tela que não vai
 * funcionar. Quem chamar a API sem token continua levando 401.
 */
export function ExigeLogin({ children }: { children: React.ReactNode }) {
  const { usuario, carregando } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!carregando && !usuario) {
      router.replace(`/entrar?destino=${encodeURIComponent(pathname)}`)
    }
  }, [carregando, usuario, router, pathname])

  if (carregando || !usuario) {
    return (
      <div className="g-shell" aria-busy="true" aria-label="Verificando sessão">
        <div className="g-side g-side-esqueleto" aria-hidden>
          <div className="skeleton g-esq-marca" />
          {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton g-esq-link" />)}
        </div>
        <main className="g-main">
          <div className="g-conteudo">
            <div className="skeleton g-esq-banner" />
            <div className="g-kpis">
              {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton g-esq-kpi" />)}
            </div>
            <span className="g-esq-texto">{carregando ? 'Verificando sessão…' : 'Redirecionando para o acesso…'}</span>
          </div>
        </main>
      </div>
    )
  }

  return <>{children}</>
}
