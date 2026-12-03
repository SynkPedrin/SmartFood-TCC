/**
 * Motores de IA (Ollama principal, Groq reserva) e montagem do prompt. Server-only.
 *
 * O gargalo real é o Ollama ler o prompt (persona + cérebro + cardápio, ~4,5 mil
 * tokens): frio, leva de 10 s a 40 s conforme a memória livre do Mac; com o prefixo
 * em cache, cerca de 1 s. Por isso este módulo:
 * - lembra o último prompt enviado ao Ollama e estima quanto dele já está em cache;
 * - com cache frio e a Groq disponível, responde pela Groq e aquece o Ollama em
 *   segundo plano, para a próxima pergunta sair rápida pelo motor local;
 * - respeita o limite de tokens por minuto da Groq (o plano gratuito é ~8 mil).
 */
import type { RestaurantSnapshot } from "./context";
import { aoVivoToContext, snapshotToContext } from "./context";
import { cerebroToContext, type Cerebro } from "./cerebro";
import { nivelDaPergunta, systemPrompt, type IAMode } from "./prompts";
import {
  alertasCardapioToContext,
  diagnosticoToContext,
  filaToContext,
  type Alerta,
} from "./diagnostico";
import { combinacoes, orcamento } from "./local";

export interface Mensagem {
  role: "system" | "user" | "assistant";
  content: string;
}

/* ─────────────────────────────── prompt ─────────────────────────────── */

/**
 * persona (modo) + cérebro (conta) + dados estáveis (cardápio, notas) no system;
 * os dados ao vivo (mesas, vendas, fila, horário) entram colados na última
 * pergunta. Motivo: o qwen3.5 é híbrido e o Ollama só reaproveita o cache até
 * ~500 tokens antes do fim do prompt anterior. Qualquer mudança antes disso (o
 * relógio no meio do system, por exemplo) obrigava a reler ~5 mil tokens.
 */
export function montarMensagens(
  mode: IAMode,
  snapshot: RestaurantSnapshot,
  cerebro: Cerebro | null,
  history: { role: "user" | "assistant"; content: string }[],
  alertas: Alerta[],
): Mensagem[] {
  const pergunta = history[history.length - 1]?.content ?? "";
  const nivel = nivelDaPergunta(pergunta);
  // O totem nunca recebe notas internas, operação ou memória da equipe.
  const memoria = cerebro
    ? mode === "admin"
      ? cerebroToContext(cerebro, { sistema: nivel.tecnica })
      : `Restaurante: ${cerebro.conta.nome}. Você é o Chef IA deste restaurante. Tom da casa: ${cerebro.conta.iaTom || "acolhedor"}, sempre cordial com o cliente.`
    : null;
  // Com orçamento, o modelo só enxerga o que cabe nele: instrução no prompt não
  // impedia modelos pequenos de citar itens mais caros. (Custa reler o prompt.)
  const limite = mode === "totem" ? orcamento(pergunta) : null;
  // Faturamento e histórico nunca chegam ao cliente, mesmo que o snapshot os traga.
  const base = mode === "admin" ? snapshot : { ...snapshot, historico: null };
  const visivel =
    limite === null
      ? base
      : { ...base, produtos: base.produtos.filter((p) => Number(p.preco) <= limite) };
  const sistema = systemPrompt(
    mode,
    snapshotToContext(
      visivel,
      [
        ...(mode === "admin" ? [alertasCardapioToContext(alertas)] : []),
        ...(limite === null
          ? []
          : [
              `COMBINAÇÕES QUE CABEM NO ORÇAMENTO DE ${limite} REAIS (comida + bebida, total já somado):\n` +
                (combinacoes(visivel.produtos, limite).join("\n") ||
                  "nenhuma combinação de comida e bebida cabe neste valor"),
            ]),
      ],
    ),
    memoria,
  );
  const mensagens: Mensagem[] = [{ role: "system", content: sistema }, ...history];
  if (mode === "admin" && history.length) {
    const aoVivo = aoVivoToContext(snapshot, [filaToContext(snapshot), diagnosticoToContext(alertas, snapshot.falhas)]);
    mensagens[mensagens.length - 1] = {
      role: "user",
      content: `${aoVivo}\n\nPERGUNTA DO GESTOR: ${pergunta}`,
    };
  }
  return mensagens;
}

/* ─────────────────────────────── motores ─────────────────────────────── */

export interface Motor {
  nome: "claude" | "ollama" | "groq";
  url: string;
  modelo: string;
  chave?: string;
}

export function motores(): Motor[] {
  const lista: Motor[] = [];
  if (process.env.ANTHROPIC_API_KEY)
    lista.push({
      nome: "claude",
      url: "https://api.anthropic.com/v1/messages",
      modelo: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      chave: process.env.ANTHROPIC_API_KEY,
    });
  const ollama = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
  if (process.env.OLLAMA_MODEL || process.env.OLLAMA_URL)
    lista.push({
      nome: "ollama",
      url: `${ollama.replace(/\/$/, "")}/api/chat`,
      modelo: process.env.OLLAMA_MODEL || "qwen3.5:9b",
      // Só o Ollama Cloud (https://ollama.com) exige chave; o local não.
      chave: process.env.OLLAMA_API_KEY,
    });
  if (process.env.GROQ_API_KEY)
    lista.push({
      nome: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      modelo: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      chave: process.env.GROQ_API_KEY,
    });
  return lista;
}

export function corpo(motor: Motor, messages: Mensagem[], maxTokens: number) {
  if (motor.nome === "claude")
    return {
      model: motor.modelo,
      system: messages.find((m) => m.role === "system")?.content,
      messages: messages.filter((m) => m.role !== "system"),
      max_tokens: maxTokens,
      thinking: { type: "between_tools" },
      stream: true,
    };
  if (motor.nome === "ollama")
    return {
      model: motor.modelo,
      messages,
      stream: true,
      // Sem "thinking": o modelo responde direto em vez de raciocinar antes.
      think: false,
      // O contexto padrão do Ollama (4k) cortaria o cérebro e o cardápio.
      // Mudar num_ctx recarrega o modelo: mantenha igual em todos os chamadores.
      options: { num_ctx: 16384, temperature: 0.2, num_predict: maxTokens },
      keep_alive: "2h",
    };
  return {
    model: motor.modelo,
    // Modelos de raciocínio gastam o max_tokens pensando; esforço baixo deixa espaço para a resposta.
    ...(motor.modelo.startsWith("openai/gpt-oss")
      ? { reasoning_effort: "low", include_reasoning: false }
      : {}),
    messages,
    temperature: 0.2,
    // Modelos de raciocínio contam o raciocínio no teto: folga para não cortar a resposta.
    max_tokens: maxTokens + 400,
    stream: true,
  };
}

/* ─────────────────────── estado do cache do Ollama ─────────────────────── */

/** Caracteres por token medidos no qwen3.5 com texto em português. */
const CHARS_POR_TOKEN = 3.2;
const ollama = {
  /** Último prompt que o Ollama leu (ou está lendo): o prefixo em cache. */
  ultimo: "",
  /** Tokens de prompt por segundo, média móvel das últimas medições. */
  taxa: Number(process.env.OLLAMA_TAXA_PROMPT) || 150,
  /** Requisições em andamento no Ollama (ele atende uma por vez). */
  ocupado: 0,
};

const serializar = (m: Mensagem[]) => m.map((x) => `${x.role}\n${x.content}`).join("\n");

/** Quanto tempo o Ollama deve levar para ler o que não está em cache, em ms. */
export function estimarLeituraOllama(messages: Mensagem[]): number {
  const texto = serializar(messages);
  let i = 0;
  const n = Math.min(texto.length, ollama.ultimo.length);
  while (i < n && texto.charCodeAt(i) === ollama.ultimo.charCodeAt(i)) i++;
  const tokens = (texto.length - i) / CHARS_POR_TOKEN;
  return (tokens / ollama.taxa) * 1000 + (ollama.ocupado ? 15_000 : 0);
}

function registrarLeitura(stats: {
  prompt_eval_count?: number;
  prompt_eval_cached_count?: number;
  prompt_eval_duration?: number;
}) {
  // prompt_eval_count inclui o que veio do cache; a velocidade é só do que foi lido.
  const n = (stats.prompt_eval_count ?? 0) - (stats.prompt_eval_cached_count ?? 0);
  const ns = stats.prompt_eval_duration ?? 0;
  // Leituras curtas (prefixo em cache) não dizem nada sobre a velocidade fria.
  if (n < 300 || ns <= 0) return;
  const taxa = n / (ns / 1e9);
  ollama.taxa = Math.round(ollama.taxa * 0.5 + taxa * 0.5);
}

/**
 * Faz o Ollama ler o prompt e parar no primeiro token: o prefixo fica em cache e a
 * próxima pergunta com o mesmo começo sai em segundos. Uma por vez, sem bloquear.
 */
export function aquecerOllama(messages: Mensagem[]) {
  const motor = motores().find((m) => m.nome === "ollama");
  if (!motor || ollama.ocupado) return;
  ollama.ocupado++;
  ollama.ultimo = serializar(messages);
  const inicio = Date.now();
  fetch(motor.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(motor.chave ? { Authorization: `Bearer ${motor.chave}` } : {}),
    },
    body: JSON.stringify({ ...corpo(motor, messages, 1), stream: false }),
    signal: AbortSignal.timeout(120_000),
  })
    .then((r) => r.json())
    .then((j) => {
      registrarLeitura(j);
      console.info(
        `[ia] ollama aquecido em ${Date.now() - inicio} ms (${(j.prompt_eval_count ?? 0) - (j.prompt_eval_cached_count ?? 0)} tokens lidos, ${j.prompt_eval_cached_count ?? 0} do cache; ${ollama.taxa} tokens/s)`,
      );
    })
    .catch((e) => {
      ollama.ultimo = "";
      console.error("[ia] aquecimento do ollama falhou:", (e as Error).message);
    })
    .finally(() => {
      ollama.ocupado--;
    });
}

/**
 * Aquece o prompt base de um modo (sem pergunta) quando a parte fora do cache é
 * grande. Barato quando já está quente: não faz nada.
 */
export function aquecerSeFrio(
  mode: IAMode,
  snapshot: RestaurantSnapshot,
  cerebro: Cerebro | null,
  alertas: Alerta[],
) {
  if (!snapshot.online || !motores().some((m) => m.nome === "ollama")) return;
  const mensagens = montarMensagens(mode, snapshot, cerebro, [{ role: "user", content: "." }], alertas);
  if (estimarLeituraOllama(mensagens) > 3_000) aquecerOllama(mensagens);
}

/* ───────────────────────── orçamento da Groq ───────────────────────── */

/** Limite de tokens por minuto da Groq (plano gratuito do gpt-oss-120b: 8 mil). */
const GROQ_TPM = Number(process.env.GROQ_TPM) || 8000;
const groqUso: { em: number; tokens: number }[] = [];

function custoGroq(messages: Mensagem[], maxTokens: number) {
  return Math.ceil(serializar(messages).length / CHARS_POR_TOKEN) + maxTokens + 400;
}

/** true se esta chamada cabe na janela de 1 minuto da Groq. */
export function groqCabe(messages: Mensagem[], maxTokens: number) {
  const agora = Date.now();
  while (groqUso.length && agora - groqUso[0].em > 60_000) groqUso.shift();
  const usado = groqUso.reduce((s, u) => s + u.tokens, 0);
  return usado + custoGroq(messages, maxTokens) <= GROQ_TPM;
}

/* ─────────────────────────────── stream ─────────────────────────────── */

export interface Aberto {
  primeiro: string;
  resto: AsyncGenerator<string>;
  parar: () => void;
}

const esperar = (ms: number) =>
  new Promise<"prazo">((ok) => setTimeout(() => ok("prazo"), ms));

/**
 * Abre o stream do motor e só devolve quando chega a primeira palavra de verdade.
 * Assim um motor que aceita a conexão mas trava, ou erra antes de responder,
 * ainda cai para o próximo em vez de deixar o cliente com a bolha vazia.
 */
export async function abrir(
  motor: Motor,
  messages: Mensagem[],
  maxTokens: number,
  prazoMs: number,
): Promise<Aberto | null> {
  const ctrl = new AbortController();
  // Teto absoluto: nada fica pendurado no motor além disto.
  const teto = setTimeout(() => ctrl.abort(), 120_000);
  let liberado = false;
  const parar = () => {
    clearTimeout(teto);
    ctrl.abort();
    if (motor.nome === "ollama" && !liberado) {
      liberado = true;
      ollama.ocupado--;
    }
  };
  if (motor.nome === "ollama") {
    ollama.ocupado++;
    ollama.ultimo = serializar(messages);
  } else if (motor.nome === "groq") groqUso.push({ em: Date.now(), tokens: custoGroq(messages, maxTokens) });

  const tentativa = (async () => {
    const res = await fetch(motor.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(motor.nome === "claude"
          ? { "x-api-key": motor.chave!, "anthropic-version": "2023-06-01" }
          : motor.chave
            ? { Authorization: `Bearer ${motor.chave}` }
            : {}),
      },
      body: JSON.stringify(corpo(motor, messages, maxTokens)),
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) {
      // Sem isto a queda para o próximo motor fica invisível (ex.: 413/429 por limite de tokens).
      throw new Error(`${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`);
    }
    const resto = pedacos(motor, res.body);
    const r = await resto.next();
    if (r.done) throw new Error("resposta vazia");
    return { primeiro: r.value, resto, parar };
  })().catch((e: Error) => {
    if (!ctrl.signal.aborted)
      console.error(`[ia] ${motor.nome} (${motor.modelo}) falhou:`, e.message);
    if (motor.nome === "ollama") ollama.ultimo = "";
    return null;
  });
  const vencedor = await Promise.race([tentativa, esperar(prazoMs)]);
  if (vencedor !== "prazo") {
    if (!vencedor) parar();
    return vencedor;
  }
  console.error(`[ia] ${motor.nome} sem primeira palavra em ${prazoMs} ms; passando adiante`);
  if (motor.nome === "ollama")
    // Deixa o Ollama terminar de ler o prompt e só então cancela: o cache de prefixo
    // fica quente e a próxima pergunta sai rápida pelo motor local.
    void tentativa.then((a) => a?.resto.return(undefined)).finally(parar);
  else parar();
  return null;
}

/** Converte o stream do motor (NDJSON no Ollama, SSE no Claude/Groq) em pedaços de texto. */
export async function* pedacos(
  motor: Motor,
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  const reader = body.getReader();
  const ler = (line: string): string | undefined => {
    const texto = line.trim();
    if (!texto) return;
    try {
      if (motor.nome === "ollama") {
        const data = JSON.parse(texto);
        if (data.error) throw new Error(String(data.error));
        if (data.done) registrarLeitura(data);
        return data.message?.content;
      }
      if (!texto.startsWith("data:")) return;
      const data = texto.slice(5).trim();
      if (data === "[DONE]") return;
      const json = JSON.parse(data);
      if (json.error) throw new Error(String(json.error.message ?? json.error));
      if (motor.nome === "claude")
        return json.type === "content_block_delta" && json.delta?.type === "text_delta"
          ? json.delta.text
          : undefined;
      return json.choices?.[0]?.delta?.content;
    } catch (e) {
      if (e instanceof SyntaxError) return; /* keep-alive ou linha parcial */
      throw e; // erro do motor no meio do stream
    }
  };
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const delta = ler(line);
        if (delta) yield delta;
      }
    }
    buffer += decoder.decode();
    const delta = ler(buffer);
    if (delta) yield delta;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/**
 * Teto da resposta inteira. Na Vercel a função morre em 60 s; rodando no Mac
 * (servico.sh) não há esse limite e o Ollama, lento sob pouca memória, ganha folga.
 */
export const LIMITE_TOTAL_MS =
  Number(process.env.IA_LIMITE_MS) || (process.env.VERCEL ? 55_000 : 90_000);
/** Silêncio máximo no meio do stream antes de encerrar a resposta. */
const SILENCIO_MAX_MS = 25_000;

/**
 * Repassa o texto ao cliente com dois limites: silêncio no meio do stream e
 * duração total. Se o motor cair depois de começar, a resposta fecha com um
 * aviso curto em vez de virar erro na tela.
 */
export function transmitir({ primeiro, resto, parar }: Aberto, inicio: number) {
  const encoder = new TextEncoder();
  let fechado = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const enviar = (texto: string) => {
        if (!fechado) controller.enqueue(encoder.encode(texto));
      };
      const aviso = (texto: string) => enviar(`\n\n_(${texto})_`);
      enviar(primeiro);
      try {
        while (!fechado) {
          const restante = LIMITE_TOTAL_MS - (Date.now() - inicio);
          const proximo = resto.next();
          proximo.catch(() => {}); // se perder a corrida, a rejeição não fica solta
          const r = await Promise.race([
            proximo,
            esperar(Math.max(0, Math.min(SILENCIO_MAX_MS, restante))),
          ]);
          if (r === "prazo") {
            aviso("A resposta demorou demais e foi encerrada aqui. Pergunte de novo para continuar.");
            break;
          }
          if (r.done) break;
          enviar(r.value);
        }
      } catch (e) {
        if (!fechado) {
          console.error("[ia] stream interrompido:", (e as Error).message);
          aviso("A conexão com o motor de IA caiu no meio da resposta. Pergunte de novo.");
        }
      } finally {
        parar();
        if (!fechado) {
          fechado = true;
          controller.close();
        }
      }
    },
    cancel() {
      // O cliente fechou a aba ou cancelou: libera o motor na hora.
      fechado = true;
      parar();
    },
  });
}
