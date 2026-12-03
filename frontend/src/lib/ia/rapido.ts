import type { PeriodoVendas, ProdutoSnapshot, RestaurantSnapshot } from "./context";
import { formatarDuracao, separarFila, type Alerta } from "./diagnostico";
import { normalizar, restricaoAlimentar, semCarne } from "./local";

/**
 * Respostas instantâneas para perguntas de um dado só ("quanto custa", "quantas
 * mesas livres", "receita de hoje"). Saem direto do banco, sem passar pelo
 * modelo: chegam em milissegundos e não erram conta.
 *
 * Só responde quando a pergunta é curta e o assunto é inequívoco; na dúvida
 * devolve null e a pergunta segue para o modelo, que trata o que é aberto.
 */
const brl = (v: string | number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Pede análise, opinião ou plano: isso é trabalho do modelo, não de consulta. */
// Radicais com \w*: "\banalis\b" nunca casava com "analise" nem "sugir" com "sugira".
const ABERTA =
  /\b(por ?que|porque|como (posso|devo|melhor|aument\w*|resolv\w*|faco|fazer|reduz\w*)|analis\w*|plano|estrateg\w*|sugest\w*|sugir\w*|suger\w*|recomend\w*|indique|indica|indicar|ideias?|promoc\w*|campanha|compar\w*|melhor(ar|ia)|devo|vale a pena|expli\w*|acoes|diagnostic\w*|descri\w*|reescrev\w*|escrev\w*|texto)\b/;

const CATEGORIAS: [RegExp, string][] = [
  [/\bbebida/, "Bebidas"],
  [/\b(burger|hamburguer|lanche)/, "Burgers"],
  [/\bentrada/, "Entradas"],
  [/\bcombo/, "Combos"],
  [/\b(sobremesa|doce)/, "Sobremesas"],
  [/\b(infantil|crianca|kids)/, "Infantil"],
];

/** Pergunta de tendência ou causa: interpretação é trabalho do modelo. */
const TENDENCIA = /\b(cai\w*|subi\w*|cresc\w*|queda|aument\w*|diminu\w*|tendenc\w*|pior\w*|evolu\w*|varia\w*|ruim|bom|boa)\b/;

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? null : `${v > 0 ? "+" : ""}${String(v).replace(".", ",")}%`;

/** Qual período do histórico a pergunta pede; null se não der para saber. */
function periodoDaPergunta(q: string): string | null {
  if (/\bontem\b/.test(q)) return "ontem";
  if (/\b(mes (passado|anterior)|ultimo mes)\b/.test(q)) return "mes_anterior_completo";
  if (/\b30 dias\b/.test(q)) return "ultimos_30_dias_fechados";
  if (/\b(semana|7 dias|semanal)\b/.test(q)) return "ultimos_7_dias_fechados";
  if (/\b(mes|mensal)\b/.test(q)) return "mes_atual_ate_ontem";
  return null;
}

const ROTULO: Record<string, string> = {
  ontem: "Ontem",
  mes_anterior_completo: "Mês anterior",
  ultimos_30_dias_fechados: "Últimos 30 dias fechados",
  ultimos_7_dias_fechados: "Últimos 7 dias fechados",
  mes_atual_ate_ontem: "Mês atual até ontem",
};
const ANTES: Record<string, string> = {
  ontem: "o mesmo dia da semana passada",
  ultimos_30_dias_fechados: "os 30 dias anteriores",
  ultimos_7_dias_fechados: "os 7 dias anteriores",
  mes_atual_ate_ontem: "o mesmo trecho do mês anterior",
};

function respostaDoHistorico(q: string, s: RestaurantSnapshot): string | null {
  const h = s.historico;
  const sobreVendas = /\b(receita|faturament\w*|fatur\w*|ticket medio|vendemos|vendeu|vendas|quant[oa]s? pedidos|mais (vendid|pedid|saiu|sai)|campe(ao|oes)|que mais vende)/.test(q);
  if (!sobreVendas) return null;
  if (!h) return s.falhas.includes("histórico de vendas")
    ? "Não consegui consultar o histórico de vendas agora. Não posso informar valores de outros períodos."
    : null;
  const nome = periodoDaPergunta(q);
  if (!nome) return null;
  if (!h.dias_com_venda) return "Não há pedido entregue registrado no último ano, então não existe histórico de vendas para esse período.";

  if (/\bmais (vendid|pedid|saiu|sai)|\bcampe(ao|oes)|\bque mais vende/.test(q)) {
    const janela = nome === "ontem" ? null : nome === "ultimos_7_dias_fechados" ? "qtd_7_dias" : "qtd_30_dias";
    if (!janela) return null;
    const semBebida = /\b(prato|comida|lanche|burger)/.test(q);
    const lista = h.produtos
      .filter((p) => p[janela] > 0 && (!semBebida || (p.categoria !== "Bebidas" && p.categoria !== "Sobremesas")))
      .sort((a, b) => b[janela] - a[janela])
      .slice(0, 5);
    if (!lista.length) return "Nenhum item entregue nesse período.";
    const onde = janela === "qtd_7_dias" ? "nos últimos 7 dias fechados" : "nos últimos 30 dias fechados";
    return `Mais vendidos ${onde}${semBebida ? " (sem bebidas e sobremesas)" : ""}: ` +
      lista.map((p, i) => `${i + 1}. **${p.nome}** (${p[janela]} un.)`).join(", ") +
      ". Conta só pedidos entregues.";
  }

  const p: PeriodoVendas | undefined = h.periodos.find((x) => x.nome === nome);
  if (!p) return null;
  const faixa = p.de === p.ate ? dm(p.de) : `${dm(p.de)} a ${dm(p.ate)}`;
  const partes = [
    `${ROTULO[nome]} (${faixa}): **receita de ${brl(p.receita)}** em ${p.pedidos} pedido(s) entregue(s), ticket médio de **${brl(p.ticket_medio)}**${p.cancelados ? `, ${p.cancelados} cancelado(s)` : ""}.`,
  ];
  const v = pct(p.variacao_receita_pct);
  if (p.anterior && v) partes.push(`Comparado com ${ANTES[nome]} (${brl(p.anterior.receita)}): **${v}** na receita.`);
  const hoje = h.periodos.find((x) => x.nome === "hoje_parcial");
  if (hoje && nome === "mes_atual_ate_ontem") partes.push(`Hoje, ainda em andamento: ${brl(hoje.receita)} em ${hoje.pedidos} pedido(s).`);
  partes.push("A receita conta só pedidos entregues.");
  return partes.join(" ");
}

function produtoCitado(q: string, produtos: ProdutoSnapshot[]) {
  // O nome mais longo ganha: "Batata com Cheddar e Bacon" antes de "Batata Frita".
  return [...produtos]
    .sort((a, b) => b.nome.length - a.nome.length)
    .find((p) => q.includes(normalizar(p.nome)));
}

export function respostaRapida(
  mode: "admin" | "totem",
  pergunta: string,
  s: RestaurantSnapshot,
  alertas: Alerta[],
  agora = Date.now(),
): string | null {
  const q = normalizar(pergunta).replace(/[?!.]+/g, " ").trim();
  if (!s.online) return null;
  const vendaveis = s.produtos.filter((p) => p.disponivel && p.categoria_detalhe?.ativo !== false);
  // Glúten e lactose saem do cadastro mesmo em pedido aberto ("me indica algo sem
  // glúten"): é saúde, e o modelo pequeno às vezes "garantia" o que não sabe.
  if (q.split(/\s+/).length <= 20 && (mode === "totem" || !ABERTA.test(q))) {
    const dieta = restricaoAlimentar(q, vendaveis) ?? semCarne(q, vendaveis);
    if (dieta) return dieta;
  }
  if (q.split(/\s+/).length > 14 || ABERTA.test(q)) return null;

  // Preço e tempo de um item citado pelo nome
  const item = produtoCitado(q, vendaveis);
  if (item && /\b(quanto custa|custa|preco|valor|quanto e|quanto sai)\b/.test(q))
    return `**${item.nome}**: **${brl(item.preco)}**, pronto em cerca de ${item.tempo_preparo} min.`;
  if (item && /\b(quanto tempo|demora|tempo de preparo|leva quanto)\b/.test(q))
    return `**${item.nome}** fica pronto em cerca de **${item.tempo_preparo} min**.`;

  // Mais caro / mais barato, no geral ou dentro de uma categoria
  const extremo = q.match(/\bmais (car[oa]|barat[oa]|em conta|economic[oa])\b/);
  if (extremo && !item) {
    const categoria = CATEGORIAS.find(([re]) => re.test(q))?.[1];
    const lista = vendaveis
      .filter((p) => !categoria || p.categoria_detalhe?.nome === categoria)
      .sort((a, b) => Number(a.preco) - Number(b.preco));
    if (!lista.length) return null;
    const barato = !extremo[1].startsWith("car");
    const p = barato ? lista[0] : lista[lista.length - 1];
    const onde = categoria ? ` em ${categoria}` : " do cardápio";
    return `Mais ${barato ? "barato" : "caro"}${onde}: **${p.nome}**, por **${brl(p.preco)}**.`;
  }

  if (mode === "totem") return null;

  // Daqui para baixo, só gestão
  if (/\bquant[oa]s? (produtos|itens|pratos|categorias)\b/.test(q) && !/vend|pedid/.test(q)) {
    const categorias = new Set(vendaveis.map((p) => p.categoria_detalhe?.nome)).size;
    const fora = s.produtos.length - vendaveis.length;
    return `O cardápio tem **${s.produtos.length} produtos** em **${categorias} categorias**${fora ? `, ${fora} deles indisponíveis para o cliente agora` : ", todos disponíveis para o cliente"}.`;
  }

  if (/\bmesas?\b/.test(q) && /\b(quant|livre|disponive|ocupad|situacao|status)/.test(q)) {
    if (s.falhas.includes("mesas"))
      return "Não consegui consultar as mesas agora. Não posso informar a ocupação do salão.";
    const por = (st: string) => s.mesas.filter((m) => m.status === st).map((m) => m.numero);
    const livres = por("disponivel"), ocupadas = por("ocupada");
    const outras = s.mesas.filter((m) => !["disponivel", "ocupada"].includes(m.status));
    return [
      `**${livres.length} de ${s.mesas.length} mesas livres** agora${livres.length ? ` (${livres.join(", ")})` : ""}.`,
      ocupadas.length ? `Ocupadas: ${ocupadas.join(", ")}.` : "Nenhuma ocupada.",
      outras.length ? `Fora de uso: ${outras.map((m) => `${m.numero} (${m.status})`).join(", ")}.` : "",
    ].filter(Boolean).join(" ");
  }

  // Outro período: sai do histórico já somado no servidor. Pergunta de tendência
  // ("caiu?", "por que subiu?") vai para o modelo, que cruza as fontes.
  const outroPeriodo = /\b(semana|mes|ontem|ano|periodo|mensal|semanal|30 dias|7 dias)\b/.test(q);
  if (outroPeriodo && !TENDENCIA.test(q)) {
    const r = respostaDoHistorico(q, s);
    if (r) return r;
  }
  if (!outroPeriodo && s.falhas.includes("indicadores de vendas") &&
    /\b(mais (vendid|pedid|saiu|sai)|campe(ao|oes) de venda|que mais vende|receita|faturament\w*|fatur\w*|ticket medio|vendemos|vendeu|vendas de hoje|quant[oa]s? pedidos)\b/.test(q))
    return "Não consegui consultar os indicadores de vendas agora. Não posso informar valores ou ranking.";

  if (/\bmais (vendid|pedid|saiu|sai)|\bcampe(ao|oes) de venda|\bque mais vende/.test(q) && !outroPeriodo) {
    const top = s.indicadores?.mais_vendidos;
    if (!s.indicadores || !top) return null;
    if (!top.length)
      return "Ainda não há pedido entregue hoje, então não existe ranking de vendas do dia.";
    const max = top[0].quantidade;
    const lideres = top.filter((p) => p.quantidade === max).map((p) => `**${p.produto__nome}**`);
    const un = (n: number) => `${n} ${n === 1 ? "unidade" : "unidades"}`;
    const lista = lideres.length > 1 ? `${lideres.slice(0, -1).join(", ")} e ${lideres.at(-1)}` : lideres[0];
    const resto = top.filter((p) => p.quantidade < max).map((p) => `${p.produto__nome} (${p.quantidade})`);
    return (lideres.length > 1
      ? `Hoje há empate no topo: ${lista}, com ${un(max)} cada.`
      : `O mais vendido hoje é ${lista}, com ${un(max)}.`) +
      (resto.length ? ` Depois: ${resto.join(", ")}.` : "") +
      " Conta só pedidos entregues.";
  }

  if (/\b(receita|faturament\w*|fatur\w*|ticket medio|vendemos|vendeu|vendas de hoje|quant[oa]s? pedidos)\b/.test(q) && !outroPeriodo) {
    const ind = s.indicadores;
    if (!ind) return null;
    return `Hoje: **receita de ${brl(ind.receita)}** em ${ind.entregues} pedido(s) entregue(s), ticket médio de **${brl(ind.ticket_medio)}**. ${ind.pedidos_hoje} pedido(s) no dia, ${ind.em_andamento} em andamento. A receita conta só pedidos entregues e não é pagamento confirmado.`;
  }

  if (s.falhas.length && /\b(atrasad|parad|demorand|esperando|alerta|pontos? de atencao|problema)/.test(q))
    return `Não consegui conferir todos os pontos de atenção: ${s.falhas.join(", ")} estão indisponíveis. Não é possível afirmar que está tudo dentro do esperado.`;
  if (s.falhas.includes("pedidos em andamento") && /\b(mesa|pedido|esper|fila|cozinha)/.test(q))
    return "Não consegui consultar os pedidos em andamento. Não posso informar a espera da cozinha agora.";

  // "Qual mesa espera há mais tempo?": o pedido mais antigo da fila do turno.
  if (/\b(mais tempo|mais antig[oa]|espera mais|esperando mais|primeir[oa] da fila)\b/.test(q) && /\b(mesa|pedido|esper|fila|cozinha)/.test(q)) {
    const { vivos, esquecidos } = separarFila(s.pedidosAbertos, agora);
    const nota = esquecidos.length
      ? ` Fora isso, há ${esquecidos.length} pedido(s) esquecido(s) de turnos anteriores na fila (${esquecidos.map((p) => `#${p.id}`).join(", ")}), que não contam como espera.`
      : "";
    const p = vivos[0];
    if (!p) return `Nenhuma mesa esperando: não há pedido do turno em andamento.${nota}`;
    const fase: Record<string, string> = { recebido: "ainda não iniciado", preparando: "em preparo", pronto: "pronto, aguardando entrega" };
    const atrasado = p.status !== "pronto" && p.idade > p.tempo_preparo_estimado;
    return `A **mesa ${p.mesa_numero}** espera há mais tempo: pedido #${p.id}, aberto há **${formatarDuracao(p.idade)}** (${fase[p.status] ?? p.status}; previsto ${p.tempo_preparo_estimado} min${atrasado ? ", já passou do previsto" : ""}).${nota}`;
  }

  if (/\b(atrasad|parad|demorand|esperando|alerta|pontos? de atencao|problema)/.test(q)) {
    const linha = (a: Alerta) => `- **${a.texto}.** ${a.acao}.`;
    if (!/\b(atrasad|parad|demorand|esperando|cozinha|pedido)/.test(q))
      return alertas.length
        ? alertas.map(linha).join("\n")
        : "Nenhum ponto de atenção agora: cozinha, salão e cardápio dentro do esperado.";
    // Atraso é só da fila do turno; pedido esquecido de outro dia vem à parte.
    const cozinha = alertas.filter((a) => a.area === "cozinha");
    const atrasos = cozinha.filter((a) => a.nivel === "alta");
    const outros = cozinha.filter((a) => a.nivel !== "alta");
    const { vivos } = separarFila(s.pedidosAbertos, agora);
    const cabeca = atrasos.length
      ? atrasos.map(linha).join("\n")
      : `Nenhum pedido do turno atrasado ou parado agora. ${vivos.length ? `${vivos.length} pedido(s) em andamento, todos dentro do tempo previsto.` : "A cozinha está sem pedidos em andamento."}`;
    return [cabeca, ...outros.map(linha)].join("\n");
  }

  return null;
}
