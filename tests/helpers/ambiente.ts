// Ambiente de teste: banco migrado e app montado com as dependências reais.
import type { FastifyInstance } from "fastify";
import { criarApp } from "../../src/app.js";
import { criarPool, migrar, type Db } from "../../src/shared/db.js";

export interface Ambiente {
  db: Db;
  app: FastifyInstance;
  fechar: () => Promise<void>;
}

export async function criarAmbiente(): Promise<Ambiente> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida: rode os testes por ./scripts/gates.sh");
  const db = criarPool(url);
  await migrar(db);
  const app = await criarApp({ db });
  return {
    db,
    app,
    fechar: async () => {
      await app.close();
      await db.end();
    },
  };
}
