// F04. API de parceiros (P04.1): as três rotas do contrato fixo do brief, em JSON.
//
// Não há regra de negócio aqui. A compra é a mesma da vitrine (P03.2), com a trava do
// evento, então R05, R06 e R07 valem igualmente para os dois canais. A API só traduz
// JSON para o serviço e o resultado de volta, na ordem de erros do brief:
// chave (401) → corpo (422) → evento (404) → vaga (409).
import type { FastifyInstance, FastifyReply } from "fastify";
import { listarEventosAVenda } from "../eventos/repositorio.js";
import type { Db } from "../shared/db.js";
import { comprarIngresso, type ResultadoDaCompra } from "../vendas/compra.js";
import type { GatewaySimulado } from "../vendas/gateway.js";
import { buscarIngresso } from "../vendas/repositorio.js";
import { vagasDosEventos } from "../vendas/vagas.js";
import { exigirChaveDeParceiro } from "./autenticacao.js";
import {
  compraDaApi,
  eventoDaApi,
  ingressoDaApi,
  responderErro,
  responderFalhaInterna,
  responderRotaInexistente,
  type CodigoDeErro,
} from "./respostas.js";
import { idPlausivel, validarPedidoDeCompra } from "./validacao.js";

export interface DepsDaApiDeParceiros {
  db: Db;
  gateway: GatewaySimulado;
  /** Chave de parceiro (PARTNER_API_KEY), documentada no README. */
  chave: string;
}

type MotivoDaRecusa = Extract<ResultadoDaCompra, { ok: false }>["motivo"];

/** Motivos de recusa de P03.2 → erros do contrato. */
const ERRO_DA_RECUSA: Record<MotivoDaRecusa, CodigoDeErro> = {
  cartao_invalido: "invalid_request",
  evento_indisponivel: "event_not_available",
  esgotado: "sold_out",
};

/**
 * Erros que o Fastify levanta antes da rota: JSON malformado, corpo vazio, tipo de
 * conteúdo sem leitor, corpo grande demais. Todo 4xx é um corpo inválido → 422.
 */
function tratarErro(erro: unknown, reply: FastifyReply): FastifyReply {
  const status = (erro as { statusCode?: unknown } | null)?.statusCode;
  if (typeof status === "number" && status >= 400 && status < 500) return responderErro(reply, "invalid_request");
  console.error("api de parceiros: falha inesperada", erro);
  return responderFalhaInterna(reply);
}

export function registrarApiDeParceiros(app: FastifyInstance, deps: DepsDaApiDeParceiros): void {
  void app.register(
    async (api) => {
      // P04.2: antes de qualquer leitura do corpo, em toda rota do prefixo (inclusive as inexistentes).
      api.addHook("onRequest", exigirChaveDeParceiro(deps.chave));
      api.setErrorHandler((erro, _req, reply) => tratarErro(erro, reply));
      api.setNotFoundHandler((_req, reply) => responderRotaInexistente(reply));

      api.get("/events", async () => {
        const eventos = await listarEventosAVenda(deps.db);
        const vagas = await vagasDosEventos(deps.db, eventos);
        return eventos.map((e) => eventoDaApi(e, vagas.get(e.id) ?? { ocupadas: 0, disponiveis: 0 }));
      });

      api.post<{ Params: { eventId: string } }>("/events/:eventId/purchases", async (req, reply) => {
        const pedido = validarPedidoDeCompra(req.headers["content-type"], req.body);
        if (!pedido) return responderErro(reply, "invalid_request");
        if (!idPlausivel(req.params.eventId)) return responderErro(reply, "event_not_available");

        const resultado = await comprarIngresso(deps.db, deps.gateway, {
          eventoId: req.params.eventId,
          canal: "partner",
          compradorId: null,
          compradorEmail: pedido.buyerEmail,
          cartao: pedido.cardNumber,
        });
        if (!resultado.ok) return responderErro(reply, ERRO_DA_RECUSA[resultado.motivo]);
        // R06: responde pendente, sem esperar o gateway.
        return reply.code(202).send(compraDaApi(resultado.ingresso));
      });

      api.get<{ Params: { ticketId: string } }>("/tickets/:ticketId", async (req, reply) => {
        const ingresso = idPlausivel(req.params.ticketId) ? await buscarIngresso(deps.db, req.params.ticketId) : null;
        if (!ingresso) return responderErro(reply, "ticket_not_found");
        return ingressoDaApi(ingresso);
      });
    },
    { prefix: "/api/partner" },
  );
}
