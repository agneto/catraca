// Auxiliares dos testes da portaria (F05): check-in pela interface, leitura do painel,
// compras dos dois canais e a simulação, no banco, do que F06 ainda vai fazer.
import { expect } from "vitest";
import type { Db } from "../../src/shared/db.js";
import { comprarIngresso } from "../../src/vendas/compra.js";
import { aplicarRespostaDoGateway, type GatewaySimulado } from "../../src/vendas/gateway.js";
import type { Navegador } from "./navegador.js";
import { CARTAO } from "./vendas.js";

/** Mensagens de R10, escritas aqui à mão: o teste não confia no texto do código. */
export const R10 = {
  invalido: "Ingresso inválido para este evento",
  cancelado: "Evento cancelado",
  naoConfirmado: "Ingresso não confirmado",
  utilizado: "Ingresso já utilizado",
  liberada: "Entrada liberada",
} as const;

/** Os seis números do painel, pelo `data-painel` de cada um. */
export function lerPainel(corpo: string): Record<string, string> {
  const painel: Record<string, string> = {};
  for (const [, chave, valor] of corpo.matchAll(/data-painel="([a-z-]+)"[^>]*>([^<]*)</g)) painel[chave!] = valor!;
  return painel;
}

export function painelEsperado(n: {
  confirmados: number;
  pendentes: number;
  checkIns: number;
  vagas: number;
  receita: string;
  estornados: number;
}): Record<string, string> {
  return {
    confirmados: String(n.confirmados),
    pendentes: String(n.pendentes),
    "check-ins": String(n.checkIns),
    "vagas-disponiveis": String(n.vagas),
    receita: n.receita,
    estornados: String(n.estornados),
  };
}

/** O texto do elemento `data-resultado-check-in`, ou null se não houver. */
export function mensagemDoCheckIn(corpo: string): string | null {
  return /<[^>]*\bdata-resultado-check-in\b[^>]*>([^<]*)</.exec(corpo)?.[1] ?? null;
}

/** O HTML da seção de check-in (ou "" se ela não estiver na página). */
export function secaoDeCheckIn(corpo: string): string {
  return /<section[^>]*id="check-in"[\s\S]*?<\/section>/.exec(corpo)?.[0] ?? "";
}

export interface RespostaDoCheckIn {
  status: number;
  mensagem: string | null;
  corpo: string;
}

export async function checkIn(nav: Navegador, eventoId: string, codigo: string): Promise<RespostaDoCheckIn> {
  const res = await nav.post(`/organizador/eventos/${eventoId}/check-in`, { codigo });
  return { status: res.statusCode, mensagem: mensagemDoCheckIn(res.body), corpo: res.body };
}

/** Check-in do dono: sempre 200, e devolve só a mensagem. */
export async function mensagemDoCheckInDoDono(nav: Navegador, eventoId: string, codigo: string): Promise<string | null> {
  const res = await checkIn(nav, eventoId, codigo);
  expect(res.status, res.corpo).toBe(200);
  return res.mensagem;
}

export async function codigoDoIngresso(db: Db, id: string): Promise<string> {
  const { rows } = await db.query<{ code: string }>("SELECT code FROM tickets WHERE id = $1", [id]);
  return rows[0]!.code;
}

export async function estadoDoCheckIn(db: Db, id: string): Promise<{ checkedIn: boolean; marcadoEm: boolean }> {
  const { rows } = await db.query<{ checked_in: boolean; checked_in_at: Date | null }>(
    "SELECT checked_in, checked_in_at FROM tickets WHERE id = $1",
    [id],
  );
  return { checkedIn: rows[0]!.checked_in, marcadoEm: rows[0]!.checked_in_at !== null };
}

/** Compra pelo canal de parceiro com o serviço de F03 (P03.2); a API de F04 corre em paralelo. */
export async function comprarPeloParceiro(db: Db, gateway: GatewaySimulado, eventoId: string, cartao: string = CARTAO.aprovaRapido): Promise<string> {
  const resultado = await comprarIngresso(db, gateway, {
    eventoId,
    canal: "partner",
    compradorId: null,
    compradorEmail: "comprador.parceiro@example.com",
    cartao,
  });
  if (!resultado.ok) throw new Error(`compra pelo parceiro recusada: ${resultado.motivo}`);
  return resultado.ingresso.id;
}

/** Resposta do gateway aplicada na hora (P03.4), para testes com o laço de entrega desligado. */
export async function responderGateway(db: Db, ingressoId: string, aprovado: boolean): Promise<void> {
  expect(await aplicarRespostaDoGateway(db, ingressoId, aprovado)).toBe(true);
}

/** Simula o cancelamento de F06 (que ainda não existe), como no contrato. */
export async function cancelarEventoNoBanco(db: Db, eventoId: string): Promise<void> {
  await db.query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [eventoId]);
}

/** Simula o efeito de F06 num ingresso: estornado ou cancelado. */
export async function mudarStatusNoBanco(db: Db, ingressoId: string, status: "refunded" | "cancelled"): Promise<void> {
  await db.query("UPDATE tickets SET status = $2 WHERE id = $1", [ingressoId, status]);
}
