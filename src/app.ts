// Ponto de composição: monta a aplicação HTTP a partir das dependências.
// Não abre porta nem inicia processos de fundo: isso é do server.ts (ou dos testes).
import cookie from "@fastify/cookie";
import formbody from "@fastify/formbody";
import Fastify, { type FastifyInstance } from "fastify";
import { registrarCancelamento } from "./cancelamento/rotas.js";
import { registrarProtecaoDaAreaDoOrganizador } from "./contas/protecao.js";
import { registrarRotasDeContas } from "./contas/rotas.js";
import { registrarSessao } from "./contas/sessao.js";
import { ExtensoesDeEventos } from "./eventos/extensoes.js";
import { registrarRotasDeEventos } from "./eventos/rotas.js";
import { registrarApiDeParceiros } from "./parceiros/rotas.js";
import { registrarPortaria } from "./portaria/rotas.js";
import type { Db } from "./shared/db.js";
import { GatewaySimulado } from "./vendas/gateway.js";
import { registrarRotasDeVendas } from "./vendas/rotas.js";
import { registrarRegraDeLotacao } from "./vendas/vagas.js";

export interface Deps {
  db: Db;
  cookieSeguro?: boolean;
  /** Pontos de extensão de F02. Os testes podem passar os seus; senão, o app cria. */
  extensoesDeEventos?: ExtensoesDeEventos;
  agora?: () => Date;
  /** Gateway de pagamento (F03). Quem liga o laço de entrega é o server.ts ou o teste. */
  gateway?: GatewaySimulado;
  /** Chave da API de parceiros (F04). */
  chaveDoParceiro: string;
}

/** Gateway simulado no modo padrão do brief (escala 1). */
export function criarGatewayPadrao(db: Db, escala = 1): GatewaySimulado {
  return new GatewaySimulado(db, { escala, intervaloMs: 100 });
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
    paginasProvisorias: { inicio: false, organizador: false },
  });

  // F02: área do organizador, página de gestão e pontos de extensão.
  const extensoes = deps.extensoesDeEventos ?? new ExtensoesDeEventos();
  registrarRotasDeEventos(app, { db: deps.db, extensoes, ...(deps.agora ? { agora: deps.agora } : {}) });

  // F03: vitrine, compra, "Meus ingressos" e a regra de lotação (R03) no ponto P02.4.
  const gateway = deps.gateway ?? criarGatewayPadrao(deps.db);
  registrarRegraDeLotacao(extensoes);
  registrarRotasDeVendas(app, { db: deps.db, gateway });

  // F04 (wave 4): API de parceiros, autenticada por X-Api-Key.
  registrarApiDeParceiros(app, { db: deps.db, gateway, chave: deps.chaveDoParceiro });

  // F05 (wave 4): painel e check-in na página de gestão.
  registrarPortaria(app, { db: deps.db, extensoes });

  // F06: cancelamento do evento (seção da página de gestão e a ação).
  registrarCancelamento(app, { db: deps.db, extensoes });

  return app;
}
