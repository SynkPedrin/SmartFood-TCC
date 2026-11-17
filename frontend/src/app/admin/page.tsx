"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ArrowRight,
  Banknote,
  ClipboardList,
  Receipt,
  ChefHat,
  BookOpen,
  UtensilsCrossed,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { categoriasApi, produtosApi, mesasApi, indicadoresApi, pedidosApi } from "@/lib/api";
import type { Indicadores } from "@/lib/ia/context";
import type { PaginatedResponse, Mesa, Pedido, PedidoStatus, Produto } from "@/types";
import { useAuth } from "@/lib/auth/AuthContext";
import { fotoCardapio } from "@/lib/cardapio";
import { MascoteIA } from "@/components/MascoteIA";
import { VideoGradiente } from "@/components/marca/VideoGradiente";

const brl = (v: string | number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const STATUS: Partial<Record<PedidoStatus, { label: string; cls: string }>> = {
  recebido: { label: "Recebido", cls: "badge-warn" },
  preparando: { label: "Em preparo", cls: "badge-purple" },
  pronto: { label: "Pronto", cls: "badge-ok" },
};

function saudacao(d: Date) {
  const h = d.getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function espera(iso: string, agora: number) {
  const min = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  return h >= 24 ? `há ${Math.floor(h / 24)} d` : `há ${h} h ${String(min % 60).padStart(2, "0")}`;
}

/** Relógio que só re-renderiza a cada 30 s (saudação, data e tempos de espera). */
function useAgora() {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return agora;
}

export default function AdminDashboard() {
  const { usuario } = useAuth();
  const agora = useAgora();
  const indicadores = useQuery<Indicadores>({ queryKey: ["indicadores"], queryFn: indicadoresApi.obter, refetchInterval: 15000 });
  const mesas = useQuery<PaginatedResponse<Mesa>>({ queryKey: ["mesas"], queryFn: mesasApi.listar, refetchInterval: 15000 });
  const produtos = useQuery<PaginatedResponse<Produto>>({ queryKey: ["produtos"], queryFn: produtosApi.listar });
  const categorias = useQuery({ queryKey: ["categorias"], queryFn: categoriasApi.listar });
  const fila = useQuery<PaginatedResponse<Pedido>>({
    queryKey: ["pedidos", "abertos"],
    queryFn: () => pedidosApi.listar({ aberto: true }),
    refetchInterval: 15000,
  });

  const i = indicadores.data;
  const listaMesas = mesas.data?.results ?? [];
  const ocupadas = listaMesas.filter((m) => m.status === "ocupada").length;
  const totalMesas = mesas.data?.count ?? 0;
  const ocupacao = totalMesas ? Math.round((ocupadas / totalMesas) * 100) : 0;
  const pedidosFila = fila.data?.results ?? [];
  const naCozinha = pedidosFila.filter((p) => p.status !== "pronto").length;
  const prontos = pedidosFila.filter((p) => p.status === "pronto").length;
  const maisVendidos = (i?.mais_vendidos ?? []).slice(0, 5);
  const topo = maisVendidos[0]?.quantidade || 1;
  const visiveis = produtos.data?.results.filter(
    (p) => p.disponivel && p.categoria_detalhe?.ativo !== false && fotoCardapio(p),
  ).length;
  const erro = indicadores.isError || mesas.isError || fila.isError || produtos.isError;
  const carregando = indicadores.isLoading;
  const nome = usuario?.first_name || usuario?.username || "equipe";
  const hoje = new Date(agora);

  const kpis = [
    {
      icon: Banknote,
      label: "Receita do dia",
      value: i ? brl(i.receita) : "—",
      desc: i ? `${i.entregues} pedidos entregues` : "Pedidos entregues hoje",
    },
    {
      icon: ClipboardList,
      label: "Pedidos hoje",
      value: i ? String(i.pedidos_hoje) : "—",
      desc: i ? `${i.em_andamento} em andamento agora` : "Consultando operação",
    },
    {
      icon: Receipt,
      label: "Ticket médio",
      value: i ? brl(i.ticket_medio) : "—",
      desc: "Por pedido entregue",
    },
    {
      icon: UtensilsCrossed,
      label: "Ocupação do salão",
      value: mesas.data ? `${ocupadas}/${totalMesas}` : "—",
      desc: mesas.data ? `${ocupacao}% das mesas ocupadas` : "Consultando salão",
      meter: mesas.data ? ocupacao : null,
    },
  ];

  function atualizar() {
    indicadores.refetch();
    mesas.refetch();
    fila.refetch();
    produtos.refetch();
    categorias.refetch();
  }

  return (
    <div className="g-dash">
      {/* ── Banner com o gradiente vivo ── */}
      <header className="g-banner">
        <VideoGradiente variante="espelhado" />
        <div className="g-banner-conteudo">
          <div className="g-banner-topo">
            <span className="g-ao-vivo">
              <i aria-hidden /> Ao vivo
            </span>
            <time className="t-mono" dateTime={hoje.toISOString()}>
              {hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} ·{" "}
              {hoje.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </time>
          </div>
          <h1>
            <span className="t-thin">{saudacao(hoje)},</span> <em className="t-serif">{nome}</em>.
          </h1>
          <div className="g-banner-rodape">
            <p>
              {fila.data ? (
                <>
                  <strong className="num">{naCozinha}</strong> {naCozinha === 1 ? "pedido" : "pedidos"} na cozinha ·{" "}
                  <strong className="num">{prontos}</strong> {prontos === 1 ? "pronto" : "prontos"} para servir ·{" "}
                  <strong className="num">{ocupadas}</strong> {ocupadas === 1 ? "mesa ocupada" : "mesas ocupadas"}
                </>
              ) : (
                "Seu restaurante, do salão à cozinha."
              )}
            </p>
            <button className="btn btn-ghost btn-sm g-banner-botao" onClick={atualizar}>
              <RefreshCw size={14} className={indicadores.isFetching ? "spin" : undefined} /> Atualizar
            </button>
          </div>
        </div>
      </header>

      {erro && (
        <div className="g-alerta" role="alert">
          <AlertTriangle size={16} />
          Alguns dados não puderam ser atualizados. Verifique a conexão com a API e tente novamente.
        </div>
      )}

      {/* ── Indicadores ── */}
      <div className="g-kpis">
        {kpis.map((k) => (
          <article key={k.label} className="g-kpi">
            <div className="g-kpi-topo">
              <span>{k.label}</span>
              <k.icon size={16} strokeWidth={1.7} />
            </div>
            {carregando && k.value === "—" ? (
              <div className="skeleton g-kpi-esq" />
            ) : (
              <strong className="g-kpi-valor num">{k.value}</strong>
            )}
            {"meter" in k && k.meter !== null && k.meter !== undefined && (
              <div className="g-medidor" role="meter" aria-valuenow={k.meter} aria-valuemin={0} aria-valuemax={100} aria-label="Ocupação">
                <span style={{ width: `${k.meter}%` }} />
              </div>
            )}
            <p>{k.desc}</p>
          </article>
        ))}
      </div>

      <div className="g-grade">
        {/* ── Fila ao vivo ── */}
        <section className="g-painel">
          <header className="g-painel-topo">
            <div>
              <span className="rotulo">Agora na cozinha</span>
              <h2>Pedidos em andamento</h2>
            </div>
            <Link href="/cozinha" className="g-link">
              Abrir fila <ArrowUpRight size={15} />
            </Link>
          </header>

          {fila.isLoading ? (
            <div className="g-linhas">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="skeleton g-linha-esq" />
              ))}
            </div>
          ) : fila.isError ? (
            <div className="empty">
              <p className="empty-title">A fila está indisponível</p>
              <p className="empty-desc">Não consegui ler os pedidos abertos. Tente atualizar.</p>
            </div>
          ) : !pedidosFila.length ? (
            <div className="empty">
              <div className="empty-icon">
                <ChefHat size={22} strokeWidth={1.7} />
              </div>
              <p className="empty-title">Tudo em dia por aqui</p>
              <p className="empty-desc">Os próximos pedidos aparecem nesta lista assim que chegam.</p>
            </div>
          ) : (
            <ul className="g-linhas">
              {pedidosFila.slice(0, 7).map((p) => {
                const st = STATUS[p.status];
                return (
                  <li key={p.id} className="g-linha">
                    <span className="g-linha-id t-mono">#{p.id}</span>
                    <span className="g-linha-mesa">
                      <strong>Mesa {String(p.mesa_numero).padStart(2, "0")}</strong>
                      <small>
                        {p.quantidade_itens} {p.quantidade_itens === 1 ? "item" : "itens"} · {espera(p.criado_em, agora)}
                      </small>
                    </span>
                    {st && <span className={`badge ${st.cls}`}>{st.label}</span>}
                    <strong className="g-linha-total num">{brl(p.total)}</strong>
                  </li>
                );
              })}
            </ul>
          )}

          <footer className="g-painel-rodape">
            <span>
              {pedidosFila.length > 7 ? `+${pedidosFila.length - 7} pedidos na fila` : `${pedidosFila.length} na fila`}
            </span>
            <Link href="/admin/pedidos" className="g-link">
              Histórico de pedidos <ArrowRight size={14} />
            </Link>
          </footer>
        </section>

        <div className="g-coluna">
          {/* ── Mais vendidos (dados do dia) ── */}
          <section className="g-painel">
            <header className="g-painel-topo">
              <div>
                <span className="rotulo menta">Hoje</span>
                <h2>Mais pedidos</h2>
              </div>
            </header>
            {maisVendidos.length ? (
              <ol className="g-ranking">
                {maisVendidos.map((m, n) => (
                  <li key={m.produto__nome}>
                    <span className="g-ranking-pos t-mono">{String(n + 1).padStart(2, "0")}</span>
                    <span className="g-ranking-nome">
                      <span>{m.produto__nome}</span>
                      <span className="g-ranking-barra">
                        <span style={{ width: `${Math.max(6, (m.quantidade / topo) * 100)}%` }} />
                      </span>
                    </span>
                    <strong className="num">{m.quantidade}</strong>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="g-vazio-curto">{carregando ? "Carregando…" : "Nenhuma venda registrada hoje ainda."}</p>
            )}
          </section>

          {/* ── Atalhos ── */}
          <section className="g-painel g-atalhos">
            <Link href="/admin/cardapio" className="g-atalho">
              <BookOpen size={18} strokeWidth={1.7} />
              <span>
                <strong>{produtos.data?.count ?? "—"} produtos no cardápio</strong>
                <small>{visiveis ?? "—"} com foto e visíveis ao cliente</small>
              </span>
              <ArrowUpRight size={16} />
            </Link>
            <Link href="/admin/mesas" className="g-atalho">
              <UtensilsCrossed size={18} strokeWidth={1.7} />
              <span>
                <strong>{totalMesas || "—"} mesas no salão</strong>
                <small>{categorias.data?.count ?? "—"} categorias no cardápio</small>
              </span>
              <ArrowUpRight size={16} />
            </Link>
          </section>

          {/* ── Assistente ── */}
          <Link href="/admin/ia" className="g-assistente">
            <span className="g-assistente-video">
              <VideoGradiente variante="girado" />
            </span>
            <MascoteIA tamanho={46} />
            <span className="g-assistente-texto">
              <strong>Assistente do restaurante</strong>
              <small>Pergunte sobre vendas, fila e cardápio. Ele responde com os dados da casa.</small>
            </span>
            <span className="g-assistente-cta">
              Perguntar <ArrowRight size={14} />
            </span>
          </Link>
        </div>
      </div>

      <p className="g-nota">
        Indicadores do dia no horário de Brasília. A receita considera pedidos entregues; o sistema não processa pagamentos.
      </p>
    </div>
  );
}
