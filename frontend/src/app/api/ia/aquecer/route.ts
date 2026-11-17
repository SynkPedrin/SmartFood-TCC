import { NextRequest } from "next/server";
import { loadSnapshot } from "@/lib/ia/context";
import { carregarCerebro } from "@/lib/ia/cerebro";
import { diagnosticar } from "@/lib/ia/diagnostico";
import { aquecerSeFrio } from "@/lib/ia/motor";
import { autorizar, authHeaders, lerJSON } from "@/lib/ia/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * Pede ao Ollama que leia o prompt do modo antes da primeira pergunta (ex.: quando
 * o cliente abre o Chef IA no totem). Responde na hora; o aquecimento segue em
 * segundo plano e não faz nada se o cache já estiver quente.
 */
export async function POST(req: NextRequest) {
  const body = await lerJSON(req, 200000);
  const mode = body?.mode === "admin" ? "admin" : "totem";
  const acesso = await autorizar(req, mode);
  if (acesso.error) return acesso.error;
  const ids = Array.isArray(body?.produtoIds)
    ? body.produtoIds.filter((id): id is number => Number.isInteger(id)).slice(0, 20000)
    : undefined;
  const [snapshot, cerebro] = await Promise.all([
    loadSnapshot(mode, authHeaders(req), ids),
    carregarCerebro(acesso.conta!),
  ]);
  aquecerSeFrio(mode, snapshot, cerebro, mode === "admin" && snapshot.online ? diagnosticar(snapshot) : []);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
