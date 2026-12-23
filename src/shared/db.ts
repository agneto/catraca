// Acesso ao PostgreSQL: pool de conexões, transações e migrações em SQL puro.
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

export type Db = pg.Pool;
export type Tx = pg.PoolClient;

export function criarPool(databaseUrl: string): Db {
  return new pg.Pool({ connectionString: databaseUrl, max: 20 });
}

/** Executa `fn` numa transação; desfaz tudo se `fn` lançar. */
export async function emTransacao<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const tx = await db.connect();
  try {
    await tx.query("BEGIN");
    const resultado = await fn(tx);
    await tx.query("COMMIT");
    return resultado;
  } catch (erro) {
    await tx.query("ROLLBACK").catch(() => {});
    throw erro;
  } finally {
    tx.release();
  }
}

const PASTA_MIGRACOES = new URL("../../migrations/", import.meta.url);
const TRAVA_MIGRACOES = 727_274; // chave do advisory lock: uma migração por vez

/** Aplica, em ordem, os arquivos migrations/*.sql ainda não aplicados. */
export async function migrar(db: Db): Promise<string[]> {
  const arquivos = (await readdir(PASTA_MIGRACOES)).filter((a) => a.endsWith(".sql")).sort();
  const aplicadas: string[] = [];
  const cliente = await db.connect();
  try {
    await cliente.query("SELECT pg_advisory_lock($1)", [TRAVA_MIGRACOES]);
    await cliente.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const { rows } = await cliente.query<{ name: string }>("SELECT name FROM schema_migrations");
    const jaAplicadas = new Set(rows.map((r) => r.name));
    for (const arquivo of arquivos) {
      if (jaAplicadas.has(arquivo)) continue;
      const sql = await readFile(new URL(arquivo, PASTA_MIGRACOES), "utf8");
      await cliente.query("BEGIN");
      try {
        await cliente.query(sql);
        await cliente.query("INSERT INTO schema_migrations (name) VALUES ($1)", [arquivo]);
        await cliente.query("COMMIT");
      } catch (erro) {
        await cliente.query("ROLLBACK");
        throw new Error(`Falha na migração ${arquivo}: ${(erro as Error).message}`);
      }
      aplicadas.push(arquivo);
    }
  } finally {
    await cliente.query("SELECT pg_advisory_unlock($1)", [TRAVA_MIGRACOES]).catch(() => {});
    cliente.release();
  }
  return aplicadas;
}
