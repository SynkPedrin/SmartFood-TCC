import type { PedidoAberto, RestaurantSnapshot } from "./context";

const brl = (v: string | number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Diagnóstico do restaurante, calculado por regras a partir do snapshot.
 *
 * É o que dá autonomia ao assistente: sem ninguém perguntar, ele sabe o que
 * pede atenção agora (pedido atrasado, prato pronto esperando, mesa sem
 * atendimento, lacuna no cardápio) e qual a próxima ação. Regras simples e
 * determinísticas: instantâneas, auditáveis e sem depender do modelo.
 */
export interface Alerta {
  nivel: "alta" | "media" | "info";
  area: "cozinha" | "salao" | "cardapio" | "vendas";
  texto: string;
  acao: string;
  /** Pedido (ou primeiro pedido) do alerta: a fila no prompt já o mostra. */
  pedido?: number;
}

/** Folga além do tempo previsto antes de chamar de atraso, em minutos. */
const FOLGA_ATRASO = 10;
/** Prato pronto esperando mais que isto já está esfriando. */
const PRONTO_PARADO = 8;
/** Mesa ocupada sem pedido por mais que isto pede alguém da equipe. */
const MESA_SEM_PEDIDO = 15;
/**
 * Pedido aberto há mais que isto não é atraso do turno: ficou esquecido na fila
 * (turno anterior, outro dia). Vira pendência de cadastro, não alarme de cozinha.
 */
export const ESQUECIDO_MIN = 4 * 60;
/** Fuso do restaurante (o mesmo TIME_ZONE do Django). */
const FUSO = "America/Sao_Paulo";

const minutosDesde = (iso: string | undefined, agora: number) => {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isFinite(t) ? Math.max(0, Math.floor((agora - t) / 60_000)) : 0;
};

/** "45 min", "2 h 10 min", "3 dias": nunca "8324 min". */
export function formatarDuracao(min: number): string {
  if (min < 90) return `${min} min`;
  if (min < 24 * 60) {
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const dias = Math.floor(min / (24 * 60));
  return dias === 1 ? "1 dia" : `${dias} dias`;
}

const diaDe = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: FUSO });
const diaMes = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" });

/** Pedidos abertos separados entre a fila de verdade e os esquecidos de turnos anteriores. */
export function separarFila(pedidos: PedidoAberto[], agora = Date.now()) {
  const vivos: (PedidoAberto & { idade: number })[] = [];
  const esquecidos: (PedidoAberto & { idade: number })[] = [];
  for (const p of pedidos) {
    const idade = minutosDesde(p.criado_em, agora);
    (idade >= ESQUECIDO_MIN ? esquecidos : vivos).push({ ...p, idade });
  }
  // Mais antigo primeiro: é quem espera há mais tempo.
  vivos.sort((a, b) => b.idade - a.idade);
  esquecidos.sort((a, b) => a.id - b.id);
  return { vivos, esquecidos };
}

/** "de outro dia (desde 11/11)" ou "aberto há 5 h": deixa claro que não é do turno. */
export function origem(iso: string, agora: number) {
  return diaDe(new Date(iso).getTime()) === diaDe(agora)
    ? `aberto há ${formatarDuracao(minutosDesde(iso, agora))}`
    : `de outro dia (desde ${diaMes(iso)})`;
}

export function diagnosticar(s: RestaurantSnapshot, agora = Date.now()): Alerta[] {
  // Lista vazia aqui significaria "tudo bem" mesmo com fontes fora do ar.
  // O histórico não entra nessa conta: sem ele a operação de agora continua conferida.
  if (s.falhas.some((f) => f !== "histórico de vendas")) return [];
  const alertas: Alerta[] = [];
  const { vivos, esquecidos } = separarFila(s.pedidosAbertos, agora);

  // Cozinha: só a fila do turno conta como atraso.
  for (const p of vivos) {
    if (p.status === "pronto") {
      const parado = minutosDesde(p.atualizado_em, agora);
      if (parado >= PRONTO_PARADO)
        alertas.push({
          nivel: "alta",
          area: "cozinha",
          pedido: p.id,
          texto: `Pedido #${p.id} da mesa ${p.mesa_numero} está pronto há ${formatarDuracao(parado)}`,
          acao: `Levar à mesa ${p.mesa_numero} e marcar como entregue`,
        });
    } else if (p.idade > p.tempo_preparo_estimado + FOLGA_ATRASO) {
      alertas.push({
        nivel: "alta",
        area: "cozinha",
        pedido: p.id,
        texto: `Pedido #${p.id} da mesa ${p.mesa_numero} está há ${formatarDuracao(p.idade)} (${p.status === "recebido" ? "ainda não iniciado" : "em preparo"}; previsto ${p.tempo_preparo_estimado} min)`,
        acao: p.status === "recebido" ? "Iniciar o preparo agora ou avisar a mesa" : "Priorizar na cozinha e avisar a mesa da demora",
      });
    }
  }
  if (esquecidos.length) {
    const ids = esquecidos.map((p) => `#${p.id}`);
    const lista = ids.length > 6 ? `${ids.slice(0, 5).join(", ")} e mais ${ids.length - 5}` : ids.join(", ");
    const um = esquecidos.length === 1;
    alertas.push({
      nivel: "media",
      area: "cozinha",
      pedido: esquecidos[0].id,
      texto: `${esquecidos.length} pedido${um ? "" : "s"} esquecido${um ? "" : "s"} na fila, ${origem(esquecidos[0].criado_em, agora)}: ${lista}`,
      acao: "Conferir com a equipe e marcar como entregue ou cancelar; não é atraso do turno atual",
    });
  }
  const naFila = vivos.filter((p) => p.status === "recebido").length;
  if (naFila >= 5)
    alertas.push({
      nivel: "media",
      area: "cozinha",
      texto: `${naFila} pedidos esperando para começar`,
      acao: "Reforçar a cozinha ou avisar as mesas sobre o tempo de espera",
    });

  // Salão
  const comPedido = new Set(s.pedidosAbertos.map((p) => p.mesa_numero));
  for (const m of s.mesas) {
    if (m.status !== "ocupada" || comPedido.has(m.numero)) continue;
    const ha = minutosDesde(m.atualizado_em, agora);
    if (ha < MESA_SEM_PEDIDO) continue;
    // Ocupada desde outro dia sem pedido: alguém esqueceu de liberar, não é cliente esperando.
    if (m.atualizado_em && diaDe(new Date(m.atualizado_em).getTime()) !== diaDe(agora))
      alertas.push({
        nivel: "media",
        area: "salao",
        texto: `Mesa ${m.numero} marcada como ocupada desde ${diaMes(m.atualizado_em)} sem pedido`,
        acao: `Liberar a mesa ${m.numero} se o cliente já saiu`,
      });
    else
      alertas.push({
        nivel: "media",
        area: "salao",
        texto: `Mesa ${m.numero} ocupada há ${formatarDuracao(ha)} sem pedido em andamento`,
        acao: `Passar na mesa ${m.numero}: oferecer ajuda ou liberar se já saíram`,
      });
  }
  if (s.mesas.length) {
    const ocupadas = s.mesas.filter((m) => m.status === "ocupada").length;
    const taxa = Math.round((ocupadas / s.mesas.length) * 100);
    if (taxa >= 80)
      alertas.push({
        nivel: "media",
        area: "salao",
        texto: `Salão com ${taxa}% de ocupação (${ocupadas} de ${s.mesas.length} mesas)`,
        acao: "Preparar a rotatividade: conferir mesas perto de fechar",
      });
  }

  // Cardápio
  const indisponiveis = s.produtos.filter((p) => !p.disponivel);
  if (indisponiveis.length)
    alertas.push({
      nivel: "media",
      area: "cardapio",
      texto: `${indisponiveis.length} item(ns) indisponível(is): ${indisponiveis.map((p) => p.nome).join(", ")}`,
      acao: "Repor ou reativar no cardápio para não perder vendas",
    });
  const porCategoria = new Map<string, number>();
  for (const p of s.produtos)
    if (p.disponivel && p.categoria_detalhe?.ativo !== false) {
      const nome = p.categoria_detalhe?.nome ?? "Sem categoria";
      porCategoria.set(nome, (porCategoria.get(nome) ?? 0) + 1);
    }
  for (const [nome, n] of Array.from(porCategoria))
    if (n <= 1)
      alertas.push({
        nivel: "media",
        area: "cardapio",
        texto: `${nome} tem só ${n} opção`,
        acao: `Cadastrar mais opções em ${nome} para o cliente ter escolha`,
      });
  const semDescricao = s.produtos.filter((p) => !p.descricao?.trim());
  if (semDescricao.length)
    alertas.push({
      nivel: "info",
      area: "cardapio",
      texto: `${semDescricao.length} item(ns) sem descrição`,
      acao: "Pedir ao assistente uma descrição para cada um",
    });

  // Vendas do dia
  const ind = s.indicadores;
  if (ind) {
    const cancelados = ind.por_status?.find((x) => x.status === "cancelado")?.quantidade ?? 0;
    if (cancelados > 0)
      alertas.push({
        nivel: "media",
        area: "vendas",
        texto: `${cancelados} pedido(s) cancelado(s) hoje`,
        acao: "Entender o motivo com a equipe (falta de item, demora, erro no pedido)",
      });
    if (ind.pedidos_hoje === 0)
      alertas.push({
        nivel: "info",
        area: "vendas",
        texto: "Nenhum pedido hoje ainda",
        acao: "Conferir se o totem e os QR codes das mesas estão acessíveis",
      });
  }

  // Tendência (histórico de dias fechados): o que um gestor só veria abrindo relatório.
  const h = s.historico;
  if (h && h.dias_com_venda >= 14) {
    const semana = h.periodos.find((p) => p.nome === "ultimos_7_dias_fechados");
    const v = semana?.variacao_receita_pct;
    if (semana?.anterior && v !== null && v !== undefined && Math.abs(v) >= 15)
      alertas.push(
        v < 0
          ? {
              nivel: "media",
              area: "vendas",
              texto: `Receita dos últimos 7 dias caiu ${String(-v).replace(".", ",")}% (${brl(semana.anterior.receita)} → ${brl(semana.receita)})`,
              acao: "Perguntar ao assistente quais pratos e dias puxaram a queda",
            }
          : {
              nivel: "info",
              area: "vendas",
              texto: `Receita dos últimos 7 dias subiu ${String(v).replace(".", ",")}% (${brl(semana.anterior.receita)} → ${brl(semana.receita)})`,
              acao: "Garantir estoque e equipe para os dias mais fortes",
            },
      );
    const queda = h.produtos
      .filter((p) => p.disponivel && p.qtd_30_dias_anteriores >= 10 && (p.variacao_qtd_pct ?? 0) <= -30)
      .sort((a, b) => (a.variacao_qtd_pct ?? 0) - (b.variacao_qtd_pct ?? 0))
      .slice(0, 2);
    for (const p of queda)
      alertas.push({
        nivel: "info",
        area: "vendas",
        texto: `${p.nome} vendeu ${String(-(p.variacao_qtd_pct ?? 0)).replace(".", ",")}% menos nos últimos 30 dias (${p.qtd_30_dias_anteriores} → ${p.qtd_30_dias} un.)`,
        acao: "Rever preço, foto e destaque, ou colocar em combo",
      });
    const parados = h.produtos.filter((p) => p.disponivel && p.qtd_30_dias === 0);
    if (parados.length)
      alertas.push({
        nivel: "info",
        area: "vendas",
        texto: `${parados.length} item(ns) sem venda nos últimos 30 dias: ${parados.map((p) => p.nome).join(", ")}`,
        acao: "Avaliar tirar do cardápio ou fazer uma ação de degustação",
      });
  }

  const ordem = { alta: 0, media: 1, info: 2 };
  return alertas.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
}

/**
 * Alertas que mudam durante o serviço (salão, vendas, fila cheia). Os de um pedido
 * só ficam de fora: a fila já traz o pedido marcado como ATRASADO ou PARADO.
 * Os de cardápio vão no bloco estável (ver alertasCardapioToContext).
 */
export function diagnosticoToContext(alertas: Alerta[], falhas: string[] = []): string {
  if (falhas.length)
    return `DIAGNÓSTICO INCOMPLETO: não foi possível consultar ${falhas.join(", ")}. Não afirme que está tudo dentro do esperado.`;
  const vivos = alertas.filter((a) => !a.pedido && a.area !== "cardapio");
  if (!vivos.length) return "OUTROS PONTOS DE ATENÇÃO: nenhum.";
  return [
    "OUTROS PONTOS DE ATENÇÃO:",
    ...vivos.map((a) => `- [${a.nivel}] ${a.texto}. Ação: ${a.acao}.`),
  ].join("\n");
}

/** Lacunas do cardápio: só mudam quando o cadastro muda, então ficam no prefixo estável. */
export function alertasCardapioToContext(alertas: Alerta[]): string {
  const cardapio = alertas.filter((a) => a.area === "cardapio");
  return cardapio.length
    ? ["LACUNAS DO CARDÁPIO (calculadas):", ...cardapio.map((a) => `- ${a.texto}. Ação: ${a.acao}.`)].join("\n")
    : "LACUNAS DO CARDÁPIO: nenhuma.";
}

/** Quantos pedidos da fila entram no prompt (os mais antigos). */
const FILA_MAX = 6;

/**
 * Fila da cozinha com idades já calculadas, mais antigo primeiro, em formato curto:
 * este bloco vai no fim do prompt e precisa caber na janela que o Ollama reaproveita.
 */
export function filaToContext(s: RestaurantSnapshot, agora = Date.now()): string {
  if (s.falhas.includes("pedidos em andamento"))
    return "FILA DA COZINHA: indisponível no momento. Não afirme que está vazia.";
  const { vivos, esquecidos } = separarFila(s.pedidosAbertos, agora);
  const fase: Record<string, string> = { recebido: "na fila", preparando: "em preparo", pronto: "pronto" };
  const linhas = [
    vivos.length
      ? `FILA DA COZINHA (${vivos.length} do turno; mais antigo primeiro; aberto / previsto):`
      : "FILA DA COZINHA: nenhum pedido do turno em andamento.",
    ...vivos.slice(0, FILA_MAX).map((p) => {
      const parado = p.status === "pronto" ? minutosDesde(p.atualizado_em, agora) : 0;
      const marca =
        p.status === "pronto"
          ? parado >= PRONTO_PARADO ? ` · PARADO há ${formatarDuracao(parado)}` : ""
          : p.idade > p.tempo_preparo_estimado + FOLGA_ATRASO ? " · ATRASADO" : "";
      return `- #${p.id} mesa ${p.mesa_numero} · ${fase[p.status] ?? p.status} · ${formatarDuracao(p.idade)} / ${p.tempo_preparo_estimado} min${marca}`;
    }),
  ];
  if (vivos.length > FILA_MAX) linhas.push(`- e mais ${vivos.length - FILA_MAX} pedido(s) mais recentes`);
  if (esquecidos.length)
    linhas.push(
      `ESQUECIDOS DE TURNOS ANTERIORES (pendência de cadastro, não atraso): ${esquecidos.map((p) => `#${p.id}`).join(", ")}, ${origem(esquecidos[0].criado_em, agora)}.`,
    );
  return linhas.join("\n");
}
