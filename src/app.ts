// Monta a aplicação HTTP a partir das dependências. Não abre porta nem
// inicia processos de fundo: quem faz isso é o server.ts (ou os testes).
import Fastify, { type FastifyInstance } from "fastify";
import type { Db } from "./shared/db.js";

export interface Deps {
  db: Db;
}

export async function criarApp(deps: Deps): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  app.get("/health", async (_req, reply) => {
    await deps.db.query("SELECT 1");
    return reply.send({ status: "ok" });
  });

  return app;
}
