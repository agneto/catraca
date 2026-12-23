// Ambiente de teste: banco migrado e limpo, app montado com as dependências reais.
import type { FastifyInstance } from "fastify";
import { criarApp } from "../../src/app.js";
import { aplicarSeed } from "../../src/contas/seed.js";
import type { ExtensoesDeEventos } from "../../src/eventos/extensoes.js";
import { criarPool, migrar, type Db } from "../../src/shared/db.js";

export interface Ambiente {
  db: Db;
  app: FastifyInstance;
  fechar: () => Promise<void>;
}

/** Apaga os dados de todas as tabelas (menos o controle de migrações). */
export async function limparBanco(db: Db): Promise<void> {
  const { rows } = await db.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'",
  );
  if (rows.length > 0) {
    await db.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} CASCADE`);
  }
}

export interface OpcoesDoAmbiente {
  seed?: boolean;
  extensoesDeEventos?: ExtensoesDeEventos;
}

export async function criarAmbiente(opcoes: OpcoesDoAmbiente = {}): Promise<Ambiente> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida: rode os testes por ./scripts/gates.sh");
  const db = criarPool(url);
  await migrar(db);
  await limparBanco(db);
  if (opcoes.seed) await aplicarSeed(db);
  const app = await criarApp({ db, ...(opcoes.extensoesDeEventos ? { extensoesDeEventos: opcoes.extensoesDeEventos } : {}) });
  return {
    db,
    app,
    fechar: async () => {
      await app.close();
      await db.end();
    },
  };
}
