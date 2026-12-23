// Rotas da área do organizador (F02). A proteção por papel vem de F01 (prefixo
// /organizador); aqui cada rota ainda confere que o evento é do organizador (R13).
import type { FastifyInstance } from "fastify";
import { emTransacao, type Db, type Tx } from "../shared/db.js";
import { lerFormulario } from "../shared/formulario.js";
import { pagina } from "../shared/layout.js";
import type { ExtensoesDeEventos } from "./extensoes.js";
import { responderEventoNaoEncontrado, responderPaginaDeGestao } from "./gestao.js";
import { listaDeEventos, paginaNovoEvento } from "./paginas.js";
import {
  atualizarEvento,
  buscarEventoDoOrganizador,
  criarEvento,
  listarEventosDoOrganizador,
  marcarPublicado,
  travarEvento,
} from "./repositorio.js";
import { MENSAGEM_EVENTO_CANCELADO, podeSerAlterado, type Evento } from "./tipos.js";
import { validarEvento, type ErrosDoEvento } from "./validacao.js";

export interface DepsDeEventos {
  db: Db;
  extensoes: ExtensoesDeEventos;
  agora?: () => Date;
}

type Params = { id: string };

/** Resultado de uma escrita na transação: o que responder depois do COMMIT/ROLLBACK. */
type Desfecho =
  | { tipo: "nao-encontrado" }
  | { tipo: "redirecionar"; aviso: string }
  | { tipo: "pagina"; evento: Evento; status: number; erro?: string; erros?: ErrosDoEvento };

class Desfazer extends Error {
  constructor(readonly desfecho: Desfecho) {
    super("desfazer");
  }
}

export function registrarRotasDeEventos(app: FastifyInstance, deps: DepsDeEventos): void {
  const agora = deps.agora ?? (() => new Date());
  const usuarioId = (req: { usuario: { id: string } | null }): string => req.usuario!.id;

  app.get("/organizador", async (req, reply) => {
    const eventos = await listarEventosDoOrganizador(deps.db, usuarioId(req));
    return reply.type("text/html").send(pagina({ titulo: "Área do organizador", usuario: req.usuario, corpo: listaDeEventos(eventos) }));
  });

  app.get("/organizador/eventos/novo", async (req, reply) =>
    reply.type("text/html").send(pagina({ titulo: "Novo evento", usuario: req.usuario, corpo: paginaNovoEvento({}) })),
  );

  app.post("/organizador/eventos", async (req, reply) => {
    const form = lerFormulario(req.body);
    const validacao = validarEvento(form, agora());
    if (!validacao.ok) {
      return reply
        .code(422)
        .type("text/html")
        .send(pagina({ titulo: "Novo evento", usuario: req.usuario, corpo: paginaNovoEvento(form, validacao.erros) }));
    }
    const evento = await criarEvento(deps.db, usuarioId(req), validacao.dados);
    return reply.redirect(`/organizador/eventos/${evento.id}?aviso=criado`, 303);
  });

  app.get<{ Params: Params; Querystring: { aviso?: string } }>("/organizador/eventos/:id", async (req, reply) => {
    const evento = await buscarEventoDoOrganizador(deps.db, req.params.id, usuarioId(req));
    if (!evento) return responderEventoNaoEncontrado(req, reply);
    return responderPaginaDeGestao(deps, req, reply, evento, { ...(req.query.aviso ? { aviso: req.query.aviso } : {}) });
  });

  /** Executa uma escrita com o evento travado; desfaz tudo se a escrita não puder acontecer. */
  async function escreverNoEvento(
    id: string,
    dono: string,
    escrita: (tx: Tx, evento: Evento) => Promise<Desfecho>,
  ): Promise<Desfecho> {
    try {
      return await emTransacao(deps.db, async (tx) => {
        const evento = await travarEvento(tx, id);
        if (!evento || evento.organizadorId !== dono) throw new Desfazer({ tipo: "nao-encontrado" });
        const desfecho = await escrita(tx, evento);
        if (desfecho.tipo === "pagina") throw new Desfazer(desfecho);
        return desfecho;
      });
    } catch (erro) {
      if (erro instanceof Desfazer) return erro.desfecho;
      throw erro;
    }
  }

  app.post<{ Params: Params }>("/organizador/eventos/:id", async (req, reply) => {
    const form = lerFormulario(req.body);
    const desfecho = await escreverNoEvento(req.params.id, usuarioId(req), async (tx, evento) => {
      if (!podeSerAlterado(evento)) return { tipo: "pagina", evento, status: 409, erro: MENSAGEM_EVENTO_CANCELADO };
      const validacao = validarEvento(form, agora());
      if (!validacao.ok) return { tipo: "pagina", evento, status: 422, erros: validacao.erros };
      if (validacao.dados.lotacao !== evento.lotacao) {
        const erroDeLotacao = await deps.extensoes.validarLotacao(tx, evento, validacao.dados.lotacao);
        if (erroDeLotacao) return { tipo: "pagina", evento, status: 422, erros: { lotacao: erroDeLotacao } };
      }
      await atualizarEvento(tx, evento.id, validacao.dados);
      return { tipo: "redirecionar", aviso: "salvo" };
    });
    if (desfecho.tipo === "nao-encontrado") return responderEventoNaoEncontrado(req, reply);
    if (desfecho.tipo === "redirecionar") return reply.redirect(`/organizador/eventos/${req.params.id}?aviso=${desfecho.aviso}`, 303);
    return responderPaginaDeGestao(deps, req, reply, desfecho.evento, {
      status: desfecho.status,
      ...(desfecho.erro ? { erro: desfecho.erro } : {}),
      ...(desfecho.erros ? { formulario: { valores: form, erros: desfecho.erros } } : {}),
    });
  });

  app.post<{ Params: Params }>("/organizador/eventos/:id/publicar", async (req, reply) => {
    const desfecho = await escreverNoEvento(req.params.id, usuarioId(req), async (tx, evento) => {
      if (!podeSerAlterado(evento)) return { tipo: "pagina", evento, status: 409, erro: MENSAGEM_EVENTO_CANCELADO };
      if (evento.status !== "draft") return { tipo: "pagina", evento, status: 409, erro: "O evento já está publicado" };
      await marcarPublicado(tx, evento.id);
      return { tipo: "redirecionar", aviso: "publicado" };
    });
    if (desfecho.tipo === "nao-encontrado") return responderEventoNaoEncontrado(req, reply);
    if (desfecho.tipo === "redirecionar") return reply.redirect(`/organizador/eventos/${req.params.id}?aviso=${desfecho.aviso}`, 303);
    return responderPaginaDeGestao(deps, req, reply, desfecho.evento, {
      status: desfecho.status,
      ...(desfecho.erro ? { erro: desfecho.erro } : {}),
    });
  });
}
