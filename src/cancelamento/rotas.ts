// F06. Cancelamento: a seção na página de gestão (P06.1) e a rota da ação.
//
// A rota fica sob /organizador, protegida por F01 (P01.2), e confere o dono com
// buscarEventoDoOrganizador antes de qualquer coisa (P02.2, R13).
import type { FastifyInstance } from "fastify";
import type { ExtensoesDeEventos } from "../eventos/extensoes.js";
import { responderEventoNaoEncontrado, responderPaginaDeGestao } from "../eventos/gestao.js";
import { buscarEventoDoOrganizador } from "../eventos/repositorio.js";
import type { Db } from "../shared/db.js";
import { MENSAGEM_SO_PUBLICADOS, cancelarEvento } from "./cancelamento.js";
import { resultadoDoCancelamento, secaoDoCancelamento } from "./paginas.js";

export interface DepsDoCancelamento {
  db: Db;
  extensoes: ExtensoesDeEventos;
}

export const SECAO_DO_CANCELAMENTO = "cancelamento";

export function registrarCancelamento(app: FastifyInstance, deps: DepsDoCancelamento): void {
  deps.extensoes.adicionarSecao({
    id: SECAO_DO_CANCELAMENTO,
    ordem: 40,
    renderizar: async ({ evento, resultado }) => secaoDoCancelamento(evento, resultado),
  });

  app.post<{ Params: { id: string } }>("/organizador/eventos/:id/cancelar", async (req, reply) => {
    const dono = req.usuario!.id;
    const evento = await buscarEventoDoOrganizador(deps.db, req.params.id, dono);
    if (!evento) return responderEventoNaoEncontrado(req, reply);

    const resultado = await cancelarEvento(deps.db, evento.id);
    if (resultado.ok) return reply.redirect(`/organizador/eventos/${evento.id}`, 303);

    const atual = (await buscarEventoDoOrganizador(deps.db, evento.id, dono)) ?? evento;
    return responderPaginaDeGestao(deps, req, reply, atual, {
      status: 409,
      resultados: { [SECAO_DO_CANCELAMENTO]: resultadoDoCancelamento(MENSAGEM_SO_PUBLICADOS) },
    });
  });
}
