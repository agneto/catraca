// Ponto de entrada do produto: migra o banco, aplica a seed e abre a porta.
import { criarApp } from "./app.js";
import { aplicarSeed } from "./contas/seed.js";
import { carregarConfig } from "./shared/config.js";
import { criarPool, migrar } from "./shared/db.js";

async function main(): Promise<void> {
  const config = carregarConfig();
  const db = criarPool(config.databaseUrl);

  const aplicadas = await migrar(db);
  if (aplicadas.length > 0) console.log(`migrações aplicadas: ${aplicadas.join(", ")}`);
  await aplicarSeed(db);
  console.log("seed aplicada");

  const app = await criarApp({ db, cookieSeguro: config.cookieSeguro });
  await app.listen({ host: "0.0.0.0", port: config.port });
  console.log(`catraca ouvindo na porta ${config.port}`);

  const encerrar = async (): Promise<void> => {
    await app.close();
    await db.end();
    process.exit(0);
  };
  process.on("SIGTERM", encerrar);
  process.on("SIGINT", encerrar);
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
