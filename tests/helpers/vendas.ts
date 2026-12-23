// Auxiliares de compra e espera para os testes de vendas.
import { expect } from "vitest";
import type { Db } from "../../src/shared/db.js";
import type { Navegador } from "./navegador.js";

export const CARTAO = {
  aprovaRapido: "4000000000000001",
  recusaRapido: "4000000000000002",
  aprovaLento: "4000000000000003",
  recusaLento: "4000000000000004",
  outroFinal: "4000000000009999",
} as const;

/** Compra pela vitrine e devolve o id do ingresso (do redirect para Meus ingressos). */
export async function comprarPelaVitrine(nav: Navegador, eventoId: string, cartao: string = CARTAO.aprovaRapido): Promise<string> {
  const res = await nav.post(`/eventos/${eventoId}/comprar`, { cartao });
  expect(res.statusCode, res.body).toBe(303);
  const id = /compra=(tkt_[a-z2-7]+)/.exec(String(res.headers.location))?.[1];
  if (!id) throw new Error(`id do ingresso não encontrado em ${res.headers.location}`);
  return id;
}

export async function statusDoIngresso(db: Db, id: string): Promise<string> {
  const { rows } = await db.query<{ status: string }>("SELECT status FROM tickets WHERE id = $1", [id]);
  return rows[0]?.status ?? "inexistente";
}

/** Espera até `condicao` ser verdadeira (ou estoura o prazo). */
export async function esperar(condicao: () => Promise<boolean>, prazoMs = 5_000, passoMs = 10): Promise<void> {
  const fim = Date.now() + prazoMs;
  while (Date.now() < fim) {
    if (await condicao()) return;
    await new Promise((r) => setTimeout(r, passoMs));
  }
  throw new Error(`condição não atendida em ${prazoMs} ms`);
}

export async function esperarStatus(db: Db, id: string, status: string, prazoMs = 5_000): Promise<void> {
  await esperar(async () => (await statusDoIngresso(db, id)) === status, prazoMs);
}

export async function vagasOcupadas(db: Db, eventoId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')",
    [eventoId],
  );
  return rows[0]!.n;
}
