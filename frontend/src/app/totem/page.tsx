"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  categoriasApi,
  produtosApi,
  mesasApi,
  pedidosApi,
  api,
} from "@/lib/api";
import { miniaturaUrl } from "@/lib/imagem";
import { fotoCardapio } from "@/lib/cardapio";
import type {
  Categoria,
  Produto,
  Mesa,
  Pedido,
  PaginatedResponse,
} from "@/types";
import ChefIA from "@/components/ChefIA";
import { SeloConfirmado } from "@/components/experiencia/Celebracao";
import { VideoGradiente } from "@/components/marca/VideoGradiente";
import { MODO_SITE } from "@/lib/site";
import { BrandLogo } from "@/components/BrandLogo";
import { useBrand } from "@/lib/brand/BrandContext";
import {
  ShoppingBag,
  Plus,
  Minus,
  ArrowLeft,
  ArrowRight,
  Clock,
  X,
  Search,
  UtensilsCrossed,
  Loader2,
  Users,
  LogOut,
  RotateCw,
  Check,
} from "lucide-react";
type Item = { produto: Produto; qtd: number };
/** Mesa escolhida nesta aba: recarregar a página não tira o cliente da mesa. */
const MESA_KEY = "smartfood:mesa";
const brl = (v: string | number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const dois = (n: number) => String(n).padStart(2, "0");

const ETAPAS = [
  { id: "recebido", nome: "Recebido" },
  { id: "preparando", nome: "Em preparo" },
  { id: "pronto", nome: "Pronto" },
  { id: "entregue", nome: "Entregue" },
];

function Acompanhamento({ codigo }: { codigo: string }) {
  const { data, isError } = useQuery<{
    status: string;
    status_display: string;
  }>({
    queryKey: ["acompanhamento", codigo],
    queryFn: () => api.get(`/acompanhamento/${codigo}/`).then((r) => r.data),
    refetchInterval: 5000,
  });
  const atual = data ? ETAPAS.findIndex((e) => e.id === data.status) : -1;
  return (
    <div className="totem-progresso" aria-live="polite">
      <p className="totem-progresso-status">
        {isError ? (
          "Não foi possível atualizar o status. Consulte o atendimento."
        ) : data?.status === "cancelado" ? (
          "Pedido cancelado. Consulte o atendimento."
        ) : (
          <>
            <i className="totem-vivo" aria-hidden />
            {data?.status_display || "Atualizando pedido…"}
          </>
        )}
      </p>
      <ol className="totem-etapas">
        {ETAPAS.map((e, i) => (
          <li
            key={e.id}
            className={atual > i ? "feita" : atual === i ? "atual" : ""}
            aria-current={atual === i ? "step" : undefined}
          >
            <span className="totem-etapa-marca" aria-hidden>
              {atual > i ? <Check size={12} strokeWidth={3} /> : i + 1}
            </span>
            {e.nome}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Ordem da vitrine: pratos principais primeiro, bebidas por último. */
const VITRINE = ["burger", "combo", "entrada", "prato", "massa", "pizza", "salada", "infantil", "sobremesa", "bebida"];
function pesoVitrine(p: Produto): number {
  const nome = (p.categoria_detalhe?.nome ?? "").toLowerCase();
  const i = VITRINE.findIndex((c) => nome.includes(c));
  return i === -1 ? VITRINE.length : i;
}

export default function TotemPage() {
  const { brand } = useBrand();
  const qc = useQueryClient();
  const [mesa, setMesa] = useState<Mesa | null>(null);
  const [cart, setCart] = useState<Item[]>([]);
  const [aberto, setAberto] = useState(false);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState<number | null>(null);
  const [ordem, setOrdem] = useState("destaque");
  const [observacao, setObservacao] = useState("");
  const [falhas, setFalhas] = useState<number[]>([]);
  const chave = useRef<string | null>(null);
  const selecionouQR = useRef(false);
  const mesaQuery = useQuery<PaginatedResponse<Mesa>>({
    queryKey: ["mesas"],
    queryFn: mesasApi.listar,
    refetchInterval: 15000,
  });
  const produtosQuery = useQuery<PaginatedResponse<Produto>>({
    queryKey: ["produtos"],
    queryFn: produtosApi.listar,
    refetchInterval: 30000,
  });
  const catsQuery = useQuery<PaginatedResponse<Categoria>>({
    queryKey: ["categorias"],
    queryFn: categoriasApi.listar,
  });
  // Escolher a mesa já a ocupa no servidor: as outras telas veem na hora.
  const sentar = useMutation({
    mutationFn: (m: Mesa) => mesasApi.sentar(m.id),
    onSuccess: (m: Mesa) => {
      setMesa(m);
      try {
        sessionStorage.setItem(MESA_KEY, String(m.id));
      } catch {
        /* navegação privada */
      }
      qc.invalidateQueries({ queryKey: ["mesas"] });
    },
    onError: (err: unknown) => {
      toast.error(
        (axios.isAxiosError(err) && err.response?.data?.detail) ||
          "Não foi possível ocupar a mesa. Tente novamente.",
      );
      qc.invalidateQueries({ queryKey: ["mesas"] });
    },
  });
  useEffect(() => {
    if (selecionouQR.current || !mesaQuery.data) return;
    selecionouQR.current = true;
    // QR code da mesa tem prioridade; sem ele, recarregar a página mantém a mesa da sessão.
    const numero = new URLSearchParams(window.location.search).get("mesa");
    let salva: string | null = null;
    try {
      salva = sessionStorage.getItem(MESA_KEY);
    } catch {
      /* navegação privada */
    }
    if (!numero && !salva) return;
    const encontrada = mesaQuery.data.results.find(
      (m) =>
        (numero ? String(m.numero) === numero : String(m.id) === salva) &&
        ["disponivel", "ocupada"].includes(m.status),
    );
    if (encontrada) sentar.mutate(encontrada);
    else if (numero) toast.error("Mesa indisponível. Consulte o atendimento.");
  }, [mesaQuery.data, sentar]);
  const pedidosDaMesa = useQuery({
    queryKey: ["mesa-pedidos", mesa?.id],
    queryFn: () => mesasApi.pedidos(mesa!.id),
    enabled: !!mesa,
    refetchInterval: 15000,
  });
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = antes;
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);
  const produtos = (produtosQuery.data?.results ?? []).filter(
    (p) =>
      p.disponivel &&
      p.categoria_detalhe?.ativo !== false &&
      fotoCardapio(p) &&
      !falhas.includes(p.id),
  );
  const categorias = (catsQuery.data?.results ?? []).filter(
    (c) => c.ativo && produtos.some((p) => p.categoria === c.id),
  );
  const filtrados = produtos
    .filter(
      (p) =>
        (!categoria || p.categoria === categoria) &&
        normalizar(`${p.nome} ${p.descricao}`).includes(normalizar(busca)),
    )
    .sort((a, b) =>
      ordem === "preco"
        ? Number(a.preco) - Number(b.preco)
        : ordem === "tempo"
          ? a.tempo_preparo - b.tempo_preparo
          : ordem === "destaque"
            ? pesoVitrine(a) - pesoVitrine(b) || a.nome.localeCompare(b.nome, "pt-BR")
            : a.nome.localeCompare(b.nome, "pt-BR"),
    );
  const total = cart.reduce((n, i) => n + Number(i.produto.preco) * i.qtd, 0);
  const quantidade = cart.reduce((n, i) => n + i.qtd, 0);
  const enviar = useMutation({
    mutationFn: () =>
      pedidosApi.criar({
        mesa: mesa!.id,
        chave_idempotencia: chave.current!,
        observacao,
        itens: cart.map((i) => ({ produto: i.produto.id, quantidade: i.qtd })),
      }),
    onSuccess: (p: Pedido) => {
      setPedido(p);
      setAberto(false);
      qc.invalidateQueries({ queryKey: ["mesas"] });
      qc.invalidateQueries({ queryKey: ["pedidos"] });
      qc.invalidateQueries({ queryKey: ["indicadores"] });
    },
    onError: (err: unknown) => {
      const detalhe = axios.isAxiosError(err)
        ? Object.values(err.response?.data ?? {})
            .flat(2)
            .join(" ")
        : "";
      toast.error(
        detalhe ||
          "Não foi possível enviar. Tente novamente; o pedido não será duplicado.",
      );
    },
  });
  function adicionar(produto: Produto) {
    if (enviar.isPending) return;
    chave.current = null;
    setCart((prev) =>
      prev.some((i) => i.produto.id === produto.id)
        ? prev.map((i) =>
            i.produto.id === produto.id
              ? { ...i, qtd: Math.min(99, i.qtd + 1) }
              : i,
          )
        : [...prev, { produto, qtd: 1 }],
    );
    toast.success(`${produto.nome} adicionado`, { duration: 1300 });
  }
  function quantidadeItem(id: number, delta: number) {
    if (enviar.isPending) return;
    chave.current = null;
    setCart((prev) =>
      prev
        .map((i) =>
          i.produto.id === id ? { ...i, qtd: Math.min(99, i.qtd + delta) } : i,
        )
        .filter((i) => i.qtd > 0),
    );
  }
  function finalizar() {
    if (!mesa || !cart.length || enviar.isPending) return;
    if (!chave.current) chave.current = crypto.randomUUID();
    enviar.mutate();
  }
  function sair() {
    // Sem pedido em andamento a mesa volta a ficar livre; com pedido, o servidor a mantém ocupada.
    if (mesa) mesasApi.liberar(mesa.id).catch(() => undefined);
    try {
      sessionStorage.removeItem(MESA_KEY);
    } catch {
      /* navegação privada */
    }
    setMesa(null);
    setCart([]);
    setPedido(null);
    setObservacao("");
    chave.current = null;
  }

  /* ─── 1. Boas-vindas: escolher a mesa ─────────────────────────── */
  if (!mesa) {
    const livres = mesaQuery.data?.results.filter((m) => m.status === "disponivel") ?? [];
    const ocupadas = mesaQuery.data?.results.filter((m) => m.status === "ocupada") ?? [];
    return (
      <main className="totem-palco">
        <VideoGradiente className="totem-palco-video" />
        <header className="totem-palco-topo">
          <span className="totem-marca">
            <BrandLogo size={34} />
            <strong>{brand.name}</strong>
          </span>
          {MODO_SITE !== "mesa" && (
            <Link href="/" className="totem-voltar">
              <ArrowLeft size={15} /> Início
            </Link>
          )}
        </header>

        <section className="totem-boas-vindas">
          <div className="totem-boas-vindas-texto">
            <span className="rotulo">Cardápio digital</span>
            <h1>
              <span className="t-thin">Bem-vindo.</span>
              <span>
                Escolha sua <em className="t-serif">mesa</em>.
              </span>
            </h1>
            <p>
              Você monta o pedido no celular e ele vai direto para a cozinha de {brand.name}. Sem fila, sem espera
              pelo garçom.
            </p>
          </div>

          <div className="totem-mesas-caixa">
            {mesaQuery.isError ? (
              <div className="totem-aviso" role="alert">
                <p>Não foi possível consultar as mesas.</p>
                <button className="btn btn-ghost btn-sm" onClick={() => mesaQuery.refetch()}>
                  <RotateCw size={14} /> Tentar novamente
                </button>
              </div>
            ) : mesaQuery.isLoading ? (
              <div className="totem-mesas">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="skeleton totem-mesa-esqueleto" />
                ))}
              </div>
            ) : (
              <>
                <div className="totem-mesas-cabeca">
                  <strong>Mesas livres</strong>
                  <span className="num">{livres.length}</span>
                </div>
                {livres.length ? (
                  <div className="totem-mesas">
                    {livres.map((m) => (
                      <button
                        key={m.id}
                        className="totem-mesa"
                        disabled={sentar.isPending}
                        onClick={() => sentar.mutate(m)}
                        aria-label={`Mesa ${dois(m.numero)}, ${m.capacidade} lugares`}
                      >
                        <span className="totem-mesa-rotulo">Mesa</span>
                        <strong className="num">{dois(m.numero)}</strong>
                        <small>
                          <Users size={12} /> {m.capacidade} lugares
                        </small>
                        <ArrowRight className="totem-mesa-seta" size={16} aria-hidden />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="totem-sem-mesa">Nenhuma mesa livre no momento. Consulte o atendimento.</p>
                )}
                {!!ocupadas.length && (
                  <div className="totem-reentrar">
                    <span>Já está sentado? Volte para a sua mesa</span>
                    <div>
                      {ocupadas.map((m) => (
                        <button
                          key={m.id}
                          className="totem-chip"
                          disabled={sentar.isPending}
                          onClick={() => sentar.mutate(m)}
                        >
                          Mesa {dois(m.numero)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
        <footer className="totem-palco-rodape">Ou aponte a câmera para o QR code da sua mesa.</footer>
      </main>
    );
  }

  /* ─── 3. Pedido enviado ───────────────────────────────────────── */
  if (pedido)
    return (
      <main className="totem-palco totem-palco-sucesso">
        <VideoGradiente className="totem-palco-video" variante="espelhado" />
        <section className="totem-sucesso">
          <SeloConfirmado tamanho={60} />
          <span className="rotulo menta">Pedido #{pedido.id} · Mesa {dois(mesa.numero)}</span>
          <h1>
            Pedido na <em className="t-serif">cozinha</em>.
          </h1>
          <p>A equipe já recebeu. Acompanhe o preparo por aqui, a tela se atualiza sozinha.</p>
          {pedido.acompanhamento && <Acompanhamento codigo={pedido.acompanhamento} />}
          <div className="totem-resumo">
            {cart.map((i) => (
              <div key={i.produto.id}>
                <span>
                  <b className="num">{i.qtd}×</b> {i.produto.nome}
                </span>
                <span className="num">{brl(Number(i.produto.preco) * i.qtd)}</span>
              </div>
            ))}
            <div className="totem-resumo-total">
              <span>Total enviado</span>
              <strong className="num">{brl(total)}</strong>
            </div>
          </div>
          <div className="totem-sucesso-acoes">
            <button
              className="btn btn-primary btn-lg"
              onClick={() => {
                setCart([]);
                setPedido(null);
                setObservacao("");
                chave.current = null;
              }}
            >
              <Plus size={17} /> Pedir mais
            </button>
            <button className="btn btn-ghost btn-lg" onClick={sair}>
              Voltar às mesas
            </button>
          </div>
          <small className="totem-nota">O pagamento é combinado com o atendimento.</small>
        </section>
      </main>
    );

  /* ─── 2. Cardápio ─────────────────────────────────────────────── */
  return (
    <main className="totem-cardapio">
      <header className="totem-topo">
        <div className="totem-topo-linha">
          <Link href={MODO_SITE === "mesa" ? "/totem" : "/"} className="totem-marca" aria-label="Voltar ao início">
            <BrandLogo size={30} />
            <strong>{brand.name}</strong>
          </Link>
          <span className="totem-mesa-selo">
            <i aria-hidden /> Mesa {dois(mesa.numero)}
          </span>
          <button
            className="btn btn-quiet btn-sm totem-trocar"
            aria-label="Trocar mesa"
            title="Trocar mesa"
            onClick={() => {
              if (!cart.length || confirm("Trocar mesa e limpar o pedido?")) sair();
            }}
          >
            <LogOut size={16} />
            <span>Trocar mesa</span>
          </button>
        </div>
        <nav className="totem-categorias" aria-label="Categorias do cardápio">
          <button onClick={() => setCategoria(null)} className={!categoria ? "selected" : ""} aria-pressed={!categoria}>
            {!categoria && <PilulaAtiva />}
            <span>Todos</span>
            <small className="num">{produtos.length}</small>
          </button>
          {categorias.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoria(c.id)}
              className={categoria === c.id ? "selected" : ""}
              aria-pressed={categoria === c.id}
            >
              {categoria === c.id && <PilulaAtiva />}
              <span>{c.nome}</span>
            </button>
          ))}
        </nav>
      </header>

      <div className="totem-conteudo">
        <section className="totem-intro">
          <div>
            <span className="rotulo">{brand.name} · Mesa {dois(mesa.numero)}</span>
            <h1>
              O que vai ser <em className="t-serif">hoje</em>?
            </h1>
          </div>
          <p>
            <Clock size={15} aria-hidden /> Tudo preparado na hora. O tempo estimado aparece em cada prato.
          </p>
        </section>

        {!!pedidosDaMesa.data?.pedidos.length && (
          <section className="totem-pedidos-mesa" aria-live="polite">
            <header>
              <strong>Pedidos da mesa</strong>
              <span>Atualiza sozinho</span>
            </header>
            {pedidosDaMesa.data.pedidos.map((p) => (
              <div key={p.id} className="totem-pedido-linha">
                <span className="num totem-pedido-id">#{p.id}</span>
                <span className="totem-pedido-itens">
                  {p.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(", ")}
                </span>
                <em className={`totem-status totem-status-${p.status}`}>{p.status_display}</em>
              </div>
            ))}
          </section>
        )}

        <div className="totem-ferramentas">
          <label className="totem-busca">
            <Search size={17} aria-hidden />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Busque um prato ou ingrediente"
              aria-label="Buscar no cardápio"
            />
            {busca && (
              <button onClick={() => setBusca("")} aria-label="Limpar busca">
                <X size={15} />
              </button>
            )}
          </label>
          <select
            className="field totem-ordem"
            value={ordem}
            onChange={(e) => setOrdem(e.target.value)}
            aria-label="Ordenar cardápio"
          >
            <option value="destaque">Destaques da casa</option>
            <option value="nome">Nome do prato</option>
            <option value="preco">Menor preço</option>
            <option value="tempo">Mais rápido</option>
          </select>
        </div>

        {produtosQuery.isError ? (
          <div className="empty">
            <div className="empty-icon">
              <UtensilsCrossed size={22} />
            </div>
            <p className="empty-title">Não foi possível carregar o cardápio</p>
            <p className="empty-desc">Verifique a conexão e tente de novo.</p>
            <button className="btn btn-ghost btn-sm" onClick={() => produtosQuery.refetch()}>
              <RotateCw size={14} /> Tentar novamente
            </button>
          </div>
        ) : produtosQuery.isLoading ? (
          <div className="totem-grade">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="totem-prato totem-prato-esqueleto">
                <div className="skeleton totem-foto" />
                <div className="skeleton" style={{ height: 18, width: "60%", margin: "18px 18px 10px" }} />
                <div className="skeleton" style={{ height: 12, width: "85%", margin: "0 18px 22px" }} />
              </div>
            ))}
          </div>
        ) : !filtrados.length ? (
          <div className="empty">
            <div className="empty-icon">
              <Search size={22} />
            </div>
            <p className="empty-title">Nenhuma opção encontrada</p>
            <p className="empty-desc">Experimente outra busca ou categoria.</p>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setBusca("");
                setCategoria(null);
              }}
            >
              Ver o cardápio todo
            </button>
          </div>
        ) : (
          <div className="totem-grade">
            {filtrados.map((p) => {
              const item = cart.find((i) => i.produto.id === p.id);
              return (
                <article className={`totem-prato ${item ? "no-pedido" : ""}`} key={p.id}>
                  <div className="totem-foto">
                    <img
                      src={miniaturaUrl(fotoCardapio(p))}
                      alt={p.nome}
                      onError={() => setFalhas((prev) => (prev.includes(p.id) ? prev : [...prev, p.id]))}
                      loading="lazy"
                    />
                    <span className="totem-tempo">
                      <Clock size={12} aria-hidden /> {p.tempo_preparo} min
                    </span>
                    {item && (
                      <span className="totem-no-pedido num" aria-label={`${item.qtd} no pedido`}>
                        {item.qtd}
                      </span>
                    )}
                  </div>
                  <div className="totem-prato-corpo">
                    <span className="totem-prato-categoria">{p.categoria_detalhe?.nome}</span>
                    <h2>{p.nome}</h2>
                    <p>{p.descricao}</p>
                    <div className="totem-prato-rodape">
                      <strong className="num">{brl(p.preco)}</strong>
                      {item ? (
                        <Quantidade
                          nome={p.nome}
                          qtd={item.qtd}
                          onMenos={() => quantidadeItem(p.id, -1)}
                          onMais={() => quantidadeItem(p.id, 1)}
                        />
                      ) : (
                        <button className="totem-adicionar" onClick={() => adicionar(p)} aria-label={`Adicionar ${p.nome}`}>
                          <Plus size={16} /> Adicionar
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <footer className="totem-rodape">
          Preços em reais. Consulte a equipe sobre alergênicos e restrições alimentares.
        </footer>
      </div>

      {!!quantidade && (
        <div className="totem-doca">
          <button className="totem-doca-botao" onClick={() => setAberto(true)}>
            <span className="totem-doca-sacola">
              <ShoppingBag size={19} />
              <b className="num">{quantidade}</b>
            </span>
            <span className="totem-doca-texto">
              <strong>Ver pedido</strong>
              <small>
                {quantidade} {quantidade === 1 ? "item" : "itens"} · Mesa {dois(mesa.numero)}
              </small>
            </span>
            <strong className="totem-doca-total num">{brl(total)}</strong>
            <ArrowRight size={18} aria-hidden />
          </button>
        </div>
      )}

      <ChefIA raised={!!quantidade} produtoIds={produtos.map((p) => p.id)} />

      {aberto && (
        <div className="totem-sacola-fundo" onClick={() => !enviar.isPending && setAberto(false)}>
          <section
            className="totem-sacola"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="totem-sacola-cabeca">
              <div>
                <span className="rotulo">Mesa {dois(mesa.numero)}</span>
                <h2 id="cart-title">Seu pedido</h2>
              </div>
              <button className="btn btn-ghost btn-icon btn-sm" aria-label="Fechar pedido" onClick={() => setAberto(false)}>
                <X size={18} />
              </button>
            </header>
            <div className="totem-sacola-itens">
              {cart.length ? (
                cart.map((i) => (
                  <div className="totem-sacola-item" key={i.produto.id}>
                    <img src={miniaturaUrl(fotoCardapio(i.produto))} alt="" />
                    <div>
                      <strong>{i.produto.nome}</strong>
                      <span className="num">{brl(Number(i.produto.preco) * i.qtd)}</span>
                    </div>
                    <Quantidade
                      pequeno
                      nome={i.produto.nome}
                      qtd={i.qtd}
                      desativado={enviar.isPending}
                      onMenos={() => quantidadeItem(i.produto.id, -1)}
                      onMais={() => quantidadeItem(i.produto.id, 1)}
                    />
                  </div>
                ))
              ) : (
                <p className="totem-sacola-vazia">Seu pedido está vazio. Escolha um prato no cardápio.</p>
              )}
              <label className="totem-observacao">
                <span>Alguma observação?</span>
                <textarea
                  className="field"
                  rows={3}
                  maxLength={500}
                  disabled={enviar.isPending}
                  value={observacao}
                  onChange={(e) => {
                    setObservacao(e.target.value);
                    chave.current = null;
                  }}
                  placeholder="Ex.: sem cebola, ponto da carne. Confirme alergias com o atendimento."
                />
              </label>
            </div>
            <footer className="totem-sacola-rodape">
              <div className="totem-sacola-total">
                <span>Total do pedido</span>
                <strong className="num">{brl(total)}</strong>
              </div>
              <button
                className="btn btn-primary btn-lg btn-block"
                disabled={!cart.length || enviar.isPending}
                onClick={finalizar}
              >
                {enviar.isPending ? (
                  <>
                    <Loader2 className="spin" size={17} /> Enviando…
                  </>
                ) : (
                  <>
                    Enviar para a cozinha <ArrowRight size={17} />
                  </>
                )}
              </button>
              <small>Revise os itens antes de confirmar. Pagamento com o atendimento.</small>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}

function Quantidade({
  nome,
  qtd,
  onMenos,
  onMais,
  desativado = false,
  pequeno = false,
}: {
  nome: string;
  qtd: number;
  onMenos: () => void;
  onMais: () => void;
  desativado?: boolean;
  pequeno?: boolean;
}) {
  return (
    <div className={`totem-qtd ${pequeno ? "pequeno" : ""}`}>
      <button disabled={desativado} aria-label={`Diminuir ${nome}`} onClick={onMenos}>
        <Minus size={pequeno ? 14 : 15} />
      </button>
      <span className="num" aria-live="polite">
        {qtd}
      </span>
      <button disabled={desativado || qtd >= 99} aria-label={`Aumentar ${nome}`} onClick={onMais}>
        <Plus size={pequeno ? 14 : 15} />
      </button>
    </div>
  );
}

/** Fundo da categoria escolhida: desliza de um botão para o outro. */
function PilulaAtiva() {
  return (
    <motion.span
      layoutId="categoria-ativa"
      className="totem-cat-ativa"
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden
    />
  );
}
