// Formato JSON da API de parceiros: o contrato fixo do brief, campo a campo.
// Os campos ficam em inglês, como no brief; ids são strings, preço em centavos e
// a data em ISO 8601 com o fuso de São Paulo.
import type { FastifyReply } from "fastify";
import type { Evento } from "../eventos/tipos.js";
import { paraIsoComFuso } from "../shared/datas.js";
import type { Ingresso, StatusDoIngresso } from "../vendas/tipos.js";
import type { Vagas } from "../vendas/vagas.js";

/** Os erros do contrato, com o status HTTP de cada um. */
const STATUS_DO_ERRO = {
  unauthorized: 401,
  invalid_request: 422,
  event_not_available: 404,
  sold_out: 409,
  ticket_not_found: 404,
} as const;

export type CodigoDeErro = keyof typeof STATUS_DO_ERRO;

export function responderErro(reply: FastifyReply, codigo: CodigoDeErro): FastifyReply {
  return reply.code(STATUS_DO_ERRO[codigo]).send({ error: codigo });
}

/** Fora do contrato: rota inexistente sob o prefixo (depois da chave) e falha inesperada. */
export function responderRotaInexistente(reply: FastifyReply): FastifyReply {
  return reply.code(404).send({ error: "not_found" });
}

export function responderFalhaInterna(reply: FastifyReply): FastifyReply {
  return reply.code(500).send({ error: "internal_error" });
}

export interface EventoDaApi {
  id: string;
  name: string;
  startsAt: string;
  priceCents: number;
  availableSeats: number;
}

export function eventoDaApi(evento: Evento, vagas: Vagas): EventoDaApi {
  return {
    id: evento.id,
    name: evento.nome,
    startsAt: paraIsoComFuso(evento.inicio),
    priceCents: evento.precoCentavos,
    availableSeats: vagas.disponiveis,
  };
}

export interface CompraDaApi {
  ticketId: string;
  code: string;
  status: StatusDoIngresso;
}

export function compraDaApi(ingresso: Ingresso): CompraDaApi {
  return { ticketId: ingresso.id, code: ingresso.codigo, status: ingresso.status };
}

export interface IngressoDaApi {
  ticketId: string;
  code: string;
  eventId: string;
  status: StatusDoIngresso;
  checkedIn: boolean;
}

export function ingressoDaApi(ingresso: Ingresso): IngressoDaApi {
  return {
    ticketId: ingresso.id,
    code: ingresso.codigo,
    eventId: ingresso.eventoId,
    status: ingresso.status,
    checkedIn: ingresso.checkedIn,
  };
}
