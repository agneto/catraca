// Ponto de composição: monta a aplicação HTTP a partir das dependências.
// Não abre porta nem inicia processos de fundo: isso é do server.ts (ou dos testes).
import cookie from "@fastify/cookie";
import formbody from "@fastify/formbody";
import Fastify, { type FastifyInstance } from "fastify";
import { registrarProtecaoDaAreaDoOrganizador } from "./contas/protecao.js";
import { registrarRotasDeContas } from "./contas/rotas.js";
import { registrarSessao } from "./contas/sessao.js";
import { ExtensoesDeEventos } from "./eventos/extensoes.js";
import { registrarRotasDeEventos } from "./eventos/rotas.js";
import type { Db } from "./shared/db.js";

export interface Deps {
  db: Db;
  cookieSeguro?: boolean;
  /** Pontos de extensão de F02. Os testes podem passar os seus; senão, o app cria. */
  extensoesDeEventos?: ExtensoesDeEventos;
  agora?: () => Date;
}

export async function criarApp(deps: Deps): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(formbody);
  await app.register(cookie);

  app.get("/health", async (_req, reply) => {
    await deps.db.query("SELECT 1");
    return reply.send({ status: "ok" });
  });

  // F01: sessão em toda requisição e área de organizador fechada por prefixo.
  registrarSessao(app, deps.db);
  registrarProtecaoDaAreaDoOrganizador(app);
  registrarRotasDeContas(app, deps.db, {
    cookieSeguro: deps.cookieSeguro ?? false,
    paginasProvisorias: { inicio: true, organizador: false },
  });

  // F02: área do organizador, página de gestão e pontos de extensão.
  const extensoes = deps.extensoesDeEventos ?? new ExtensoesDeEventos();
  registrarRotasDeEventos(app, { db: deps.db, extensoes, ...(deps.agora ? { agora: deps.agora } : {}) });

  return app;
}
