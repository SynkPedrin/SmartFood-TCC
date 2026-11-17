'use client'

import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, ChevronRight } from 'lucide-react'
import { TOKEN_KEY } from '@/lib/api'
import type { Alerta } from '@/lib/ia/diagnostico'

/**
 * O que pede atenção agora, sem o gestor perguntar: pedido atrasado, prato pronto
 * parado, mesa sem atendimento, lacuna no cardápio. Vem de regras no servidor e
 * se confere a cada minuto. Clicar pede à IA o plano de ação.
 */
export default function PontosDeAtencao({ onPerguntar, ocupado }: { onPerguntar: (texto: string) => void; ocupado: boolean }) {
  const { data, isError, isLoading } = useQuery<{ alertas: Alerta[] }>({
    queryKey: ['diagnostico'],
    queryFn: async () => {
      const token = localStorage.getItem(TOKEN_KEY)
      const res = await fetch('/api/ia/diagnostico', { headers: token ? { Authorization: `Token ${token}` } : {} })
      if (!res.ok) throw new Error('diagnóstico indisponível')
      return res.json()
    },
    // Atraso depende do relógio, não só de eventos: confere a cada minuto.
    refetchInterval: 60_000,
  })
  const alertas = data?.alertas ?? []

  return (
    <div className="ia-cartao ia-atencao">
      <h3>
        <AlertTriangle size={15} /> Pontos de atenção
        {alertas.length > 0 && <span className="ia-atencao-qtd num">{alertas.length}</span>}
      </h3>
      {isLoading ? (
        <div className="ia-atencao-carregando" aria-label="Conferindo">
          <span className="skeleton" /><span className="skeleton" /><span className="skeleton" />
        </div>
      ) : isError ? (
        <p className="ia-atencao-vazio">Não foi possível conferir agora.</p>
      ) : !alertas.length ? (
        <p className="ia-atencao-vazio ok"><CheckCircle2 size={15} /> Tudo dentro do esperado.</p>
      ) : (
        <ul>
          {alertas.slice(0, 5).map((a) => (
            <li key={a.texto}>
              <button
                type="button"
                disabled={ocupado}
                title="Pedir um plano de ação à IA"
                onClick={() => onPerguntar(`Como resolvo agora: ${a.texto}? Sugestão inicial: ${a.acao}.`)}
              >
                <span className={`ia-nivel ${a.nivel}`} aria-label={`Prioridade ${a.nivel}`} />
                <span className="ia-alerta">
                  <strong>{a.texto}</strong>
                  <span>{a.acao}</span>
                </span>
                <ChevronRight size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
