// F05. Check-in e painel: duas seções na página de gestão (P02.2) e a rota do check-in.
//
// As seções só aparecem para o dono do evento porque a página de gestão de F02 já
// responde 404 para os outros (R13). A rota fica sob /organizador, protegida por F01
// (P01.2), e confere o dono por buscarEventoDoOrganizador antes de qualquer leitura.
import type { FastifyInstance } from "fastify";
import type { ExtensoesDeEventos } from "../eventos/extensoes.js";
import { responderEventoNaoEncontrado, responderPaginaDeGestao } from "../eventos/gestao.js";
import { buscarEventoDoOrganizador } from "../eventos/repositorio.js";
import type { Db } from "../shared/db.js";
import { lerFormulario } from "../shared/formulario.js";
import { fazerCheckIn } from "./checkin.js";
import { resultadoDoCheckIn, secaoDoCheckIn, secaoDoPainel } from "./paginas.js";
import { calcularPainel } from "./painel.js";

export interface DepsDaPortaria {
  db: Db;
  extensoes: ExtensoesDeEventos;
}

/** Ids das seções, usados também para entregar o resultado do check-in à seção certa. */
export const SECAO_DO_PAINEL = "painel";
export const SECAO_DO_CHECK_IN = "check-in";

export function registrarPortaria(app: FastifyInstance, deps: DepsDaPortaria): void {
  deps.extensoes.adicionarSecao({
    id: SECAO_DO_PAINEL,
    ordem: 20,
    renderizar: async ({ db, evento }) => secaoDoPainel(await calcularPainel(db, evento)),
  });
  deps.extensoes.adicionarSecao({
    id: SECAO_DO_CHECK_IN,
    ordem: 30,
    renderizar: async ({ evento, resultado }) => secaoDoCheckIn(evento, resultado),
  });

  app.post<{ Params: { id: string } }>("/organizador/eventos/:id/check-in", async (req, reply) => {
    const dono = req.usuario!.id;
    const evento = await buscarEventoDoOrganizador(deps.db, req.params.id, dono);
    if (!evento) return responderEventoNaoEncontrado(req, reply);

    const { codigo = "" } = lerFormulario(req.body);
    const resultado = await fazerCheckIn(deps.db, evento.id, codigo);

    // A página mostra o evento e o painel como ficaram depois do check-in.
    const atual = (await buscarEventoDoOrganizador(deps.db, evento.id, dono)) ?? evento;
    return responderPaginaDeGestao(deps, req, reply, atual, {
      resultados: { [SECAO_DO_CHECK_IN]: resultadoDoCheckIn(resultado) },
    });
  });
}
