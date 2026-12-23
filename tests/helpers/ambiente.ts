// Ambiente de teste: banco migrado e limpo, app montado com as dependências reais.
import type { FastifyInstance } from "fastify";
import { criarApp, criarGatewayPadrao } from "../../src/app.js";
import { aplicarSeed } from "../../src/contas/seed.js";
import type { ExtensoesDeEventos } from "../../src/eventos/extensoes.js";
import { criarPool, migrar, type Db } from "../../src/shared/db.js";
import type { GatewaySimulado } from "../../src/vendas/gateway.js";

export interface Ambiente {
  db: Db;
  app: FastifyInstance;
  gateway: GatewaySimulado;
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
  /** Liga o laço de entrega do gateway (padrão: sim). Desligado, os ingressos ficam pendentes. */
  iniciarGateway?: boolean;
}

/** Escala do atraso do gateway nos testes: GATEWAY_DELAY_SCALE dos gates (padrão 0,05). */
/** Chave de parceiro nos testes: a mesma de demonstração do README. */
export const CHAVE_DO_PARCEIRO = "catraca-parceiro-demo";

const ESCALA_NOS_TESTES = Number(process.env.GATEWAY_DELAY_SCALE ?? 0.05);

export async function criarAmbiente(opcoes: OpcoesDoAmbiente = {}): Promise<Ambiente> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida: rode os testes por ./scripts/gates.sh");
  const db = criarPool(url);
  await migrar(db);
  await limparBanco(db);
  if (opcoes.seed) await aplicarSeed(db);
  const gateway = criarGatewayPadrao(db, ESCALA_NOS_TESTES);
  const app = await criarApp({
    db,
    gateway,
    chaveDoParceiro: CHAVE_DO_PARCEIRO,
    ...(opcoes.extensoesDeEventos ? { extensoesDeEventos: opcoes.extensoesDeEventos } : {}),
  });
  if (opcoes.iniciarGateway ?? true) gateway.iniciar();
  return {
    db,
    app,
    gateway,
    fechar: async () => {
      await gateway.parar();
      await app.close();
      await db.end();
    },
  };
}
