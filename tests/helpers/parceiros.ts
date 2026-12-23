// Auxiliares para chamar a API de parceiros (F04) nos testes.
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { expect } from "vitest";
import type { Db } from "../../src/shared/db.js";
import { CHAVE_DO_PARCEIRO } from "./ambiente.js";
import { CARTAO, esperar } from "./vendas.js";

export const PREFIXO = "/api/partner";

export interface EventoListado {
  id: string;
  name: string;
  startsAt: string;
  priceCents: number;
  availableSeats: number;
}

export interface CompraAceita {
  ticketId: string;
  code: string;
  status: string;
}

export interface OpcoesDaChamada {
  /** Valor de X-Api-Key; null para não enviar o cabeçalho. Padrão: a chave certa. */
  chave?: string | null;
}

export interface OpcoesDaCompra extends OpcoesDaChamada {
  /** Content-Type enviado; null para não enviar. Padrão: application/json. */
  tipo?: string | null;
}

function cabecalhoDaChave(chave: string | null | undefined): Record<string, string> {
  const valor = chave === undefined ? CHAVE_DO_PARCEIRO : chave;
  return valor === null ? {} : { "x-api-key": valor };
}

/** Corpo válido de compra; `extra` troca ou acrescenta campos. */
export function pedidoValido(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { buyerEmail: "ana@example.com", cardNumber: CARTAO.aprovaRapido, ...extra };
}

export function listar(app: FastifyInstance, opcoes: OpcoesDaChamada = {}): Promise<LightMyRequestResponse> {
  return app.inject({ method: "GET", url: `${PREFIXO}/events`, headers: cabecalhoDaChave(opcoes.chave) });
}

/** Compra pela API. Objeto vira JSON; string vai como está (para corpos malformados); undefined, sem corpo. */
export function comprar(
  app: FastifyInstance,
  eventoId: string,
  corpo: unknown = pedidoValido(),
  opcoes: OpcoesDaCompra = {},
): Promise<LightMyRequestResponse> {
  const tipo = opcoes.tipo === undefined ? "application/json" : opcoes.tipo;
  return app.inject({
    method: "POST",
    url: `${PREFIXO}/events/${eventoId}/purchases`,
    headers: { ...cabecalhoDaChave(opcoes.chave), ...(tipo === null ? {} : { "content-type": tipo }) },
    ...(corpo === undefined ? {} : { payload: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }),
  });
}

export function consultar(app: FastifyInstance, ticketId: string, opcoes: OpcoesDaChamada = {}): Promise<LightMyRequestResponse> {
  return app.inject({ method: "GET", url: `${PREFIXO}/tickets/${ticketId}`, headers: cabecalhoDaChave(opcoes.chave) });
}

/** Compra que tem de ser aceita (202); devolve o corpo. */
export async function comprarPelaApi(
  app: FastifyInstance,
  eventoId: string,
  cartao: string = CARTAO.aprovaRapido,
  email = "ana@example.com",
): Promise<CompraAceita> {
  const res = await comprar(app, eventoId, { buyerEmail: email, cardNumber: cartao });
  expect(res.statusCode, res.body).toBe(202);
  return res.json<CompraAceita>();
}

/** O evento como a listagem da API o mostra (undefined se não estiver nela). */
export async function eventoNaListagem(app: FastifyInstance, eventoId: string): Promise<EventoListado | undefined> {
  const res = await listar(app);
  expect(res.statusCode, res.body).toBe(200);
  return res.json<EventoListado[]>().find((e) => e.id === eventoId);
}

export function esperarErro(res: LightMyRequestResponse, status: number, erro: string): void {
  expect({ status: res.statusCode, corpo: res.json() as unknown }).toEqual({ status, corpo: { error: erro } });
}

/** Espera a consulta da API mostrar o status pedido (ou estoura o prazo). */
export async function esperarStatusNaApi(app: FastifyInstance, ticketId: string, status: string, prazoMs = 5_000): Promise<void> {
  await esperar(async () => (await consultar(app, ticketId)).json<{ status: string }>().status === status, prazoMs, 20);
}

/** Ingressos do evento em qualquer status (prova que um erro não criou ingresso). */
export async function contarIngressos(db: Db, eventoId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM tickets WHERE event_id = $1", [eventoId]);
  return rows[0]!.n;
}

/** Compra por HTTP de verdade (fetch num servidor aberto), para as rajadas simultâneas. Devolve o status. */
export async function comprarPorHttp(base: string, eventoId: string, corpo: Record<string, unknown>): Promise<number> {
  const res = await fetch(`${base}${PREFIXO}/events/${eventoId}/purchases`, {
    method: "POST",
    headers: { "x-api-key": CHAVE_DO_PARCEIRO, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  await res.arrayBuffer();
  return res.status;
}
