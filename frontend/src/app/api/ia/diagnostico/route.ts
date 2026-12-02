import { NextRequest } from "next/server";
import { loadSnapshot } from "@/lib/ia/context";
import { carregarCerebro } from "@/lib/ia/cerebro";
import { diagnosticar } from "@/lib/ia/diagnostico";
import { aquecerSeFrio } from "@/lib/ia/motor";
import { autorizar, authHeaders } from "@/lib/ia/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Pontos de atenção do restaurante agora, por regras: sem modelo, instantâneo. */
export async function GET(req: NextRequest) {
  const acesso = await autorizar(req, "admin");
  if (acesso.error) return acesso.error;
  const snapshot = await loadSnapshot("admin", authHeaders(req));
  if (!snapshot.online)
    return Response.json({ error: "Dados do restaurante indisponíveis." }, { status: 503 });
  if (snapshot.falhas.length)
    return Response.json(
      { error: `Não foi possível conferir: ${snapshot.falhas.join(", ")}.`, falhas: snapshot.falhas },
      { status: 503, headers: { "Cache-Control": "no-store", "X-Dados": "parcial" } },
    );
  const alertas = diagnosticar(snapshot);
  // A tela da IA consulta isto a cada minuto: aproveita para manter o prompt de
  // gestão no cache do Ollama, e a primeira pergunta do gestor sai rápida.
  aquecerSeFrio("admin", snapshot, await carregarCerebro(acesso.conta!), alertas);
  return Response.json(
    { alertas, atualizado_em: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
