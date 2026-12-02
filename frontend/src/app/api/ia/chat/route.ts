import { NextRequest } from "next/server";
import { loadSnapshot } from "@/lib/ia/context";
import { carregarCerebro } from "@/lib/ia/cerebro";
import { nivelDaPergunta } from "@/lib/ia/prompts";
import { diagnosticar } from "@/lib/ia/diagnostico";
import { respostaRapida } from "@/lib/ia/rapido";
import { autorizar, authHeaders, lerJSON } from "@/lib/ia/server";
import { respostaLocal } from "@/lib/ia/local";
import {
  LIMITE_TOTAL_MS,
  abrir,
  aquecerOllama,
  estimarLeituraOllama,
  groqCabe,
  montarMensagens,
  motores,
  transmitir,
} from "@/lib/ia/motor";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
export async function POST(req: NextRequest) {
  const inicio = Date.now();
  const body = await lerJSON(req);
  if (
    !body ||
    !["admin", "totem"].includes(String(body.mode)) ||
    !Array.isArray(body.messages) ||
    (body.conta !== undefined && typeof body.conta !== "string")
  )
    return Response.json(
      { error: "Formato da conversa inválido." },
      { status: 400 },
    );
  const mode = body.mode === "totem" ? "totem" : "admin";
  const acesso = await autorizar(req, mode, body.conta as string | undefined, { degradar: true });
  if (acesso.error) return acesso.error;
  const history: ChatMessage[] = [];
  for (const m of body.messages.slice(-12)) {
    if (
      !m ||
      !["user", "assistant"].includes(m.role) ||
      typeof m.content !== "string" ||
      m.content.length > 3000
    )
      return Response.json(
        { error: "Mensagens devem ter até 3.000 caracteres." },
        { status: 400 },
      );
    if (m.content.trim()) history.push(m);
  }
  if (!history.length || history[history.length - 1].role !== "user")
    return Response.json({ error: "Envie uma pergunta." }, { status: 400 });
  const ids = Array.isArray(body.produtoIds)
    ? body.produtoIds
        .filter((id): id is number => Number.isInteger(id))
        .slice(0, 20000)
    : undefined;
  const [snapshot, cerebro] = await Promise.all([
    loadSnapshot(mode, authHeaders(req), ids),
    carregarCerebro(acesso.conta!),
  ]);
  const pergunta = history[history.length - 1].content;
  const nivel = nivelDaPergunta(pergunta);
  const headers = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Cerebro": acesso.conta!,
    "X-Cerebro-Status": cerebro ? "carregado" : "ausente",
    ...(acesso.contaRecusada ? { "X-Conta-Recusada": acesso.contaRecusada } : {}),
    "X-Dados": snapshot.falhas.length ? "parcial" : "online",
  };
  const alertas =
    mode === "admin" && snapshot.online ? diagnosticar(snapshot) : [];
  const local = () =>
    new Response(respostaLocal(mode, pergunta, snapshot, history, alertas), {
      headers: { ...headers, "X-Assistente": "local" },
    });
  if (!snapshot.online) return local();
  // Pergunta de um dado só sai direto do banco, em milissegundos e sem erro de conta.
  const rapida = respostaRapida(mode, pergunta, snapshot, alertas);
  if (rapida)
    return new Response(rapida, {
      headers: { ...headers, "X-Assistente": "dados", "X-Nivel": "instantanea" },
    });
  const mensagens = montarMensagens(mode, snapshot, cerebro, history, alertas);

  // Claude é o motor principal; Ollama e Groq são contingências configuráveis.
  const [claude, ollama, groq] = [
    motores().find((m) => m.nome === "claude"),
    motores().find((m) => m.nome === "ollama"),
    motores().find((m) => m.nome === "groq"),
  ];
  const groqOk = !!groq && groqCabe(mensagens, nivel.maxTokens);
  const restante = () => LIMITE_TOTAL_MS - (Date.now() - inicio) - 3_000;
  const responder = (motor: NonNullable<typeof ollama>, aberto: Awaited<ReturnType<typeof abrir>>) =>
    aberto &&
    new Response(transmitir(aberto, inicio), {
      headers: { ...headers, "X-Assistente": motor.nome, "X-Nivel": nivel.nivel },
    });

  if (claude && restante() > 3_000) {
    const prazo = Math.min(PRAZO_COM_RESERVA_MS, restante());
    const r = responder(claude, await abrir(claude, mensagens, nivel.maxTokens, prazo));
    if (r) return r;
  }
  if (ollama) {
    const leitura = estimarLeituraOllama(mensagens);
    console.info(`[ia] leitura estimada do ollama: ${Math.round(leitura / 1000)} s${groqOk ? "" : " (groq indisponível)"}`);
    if (groqOk && leitura > PRAZO_COM_RESERVA_MS) {
      // Cache frio: a Groq responde agora e o Ollama lê o prompt em segundo plano.
      aquecerOllama(mensagens);
    } else {
      const prazo = groqOk ? PRAZO_COM_RESERVA_MS : restante();
      const r = responder(ollama, await abrir(ollama, mensagens, nivel.maxTokens, prazo));
      if (r) return r;
    }
  }
  if (groq && groqCabe(mensagens, nivel.maxTokens) && restante() > 3_000) {
    const r = responder(groq, await abrir(groq, mensagens, nivel.maxTokens, restante()));
    if (r) return r;
  }
  return local();
}

/** Prazo do Ollama para a primeira palavra quando há a Groq como reserva. */
const PRAZO_COM_RESERVA_MS = 20_000;
