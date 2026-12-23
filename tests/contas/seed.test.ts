// F01-AC04: seed idempotente.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CONTAS_DA_SEED, aplicarSeed } from "../../src/contas/seed.js";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { SEED, logado } from "../helpers/navegador.js";

describe("F01 seed", () => {
  let amb: Ambiente;
  beforeAll(async () => {
    amb = await criarAmbiente();
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("roda duas vezes sem erro e sem duplicar contas", async () => {
    await aplicarSeed(amb.db);
    await aplicarSeed(amb.db);
    const { rows } = await amb.db.query<{ email: string; role: string; n: number }>(
      "SELECT lower(email) AS email, role, count(*)::int AS n FROM users GROUP BY 1, 2 ORDER BY 1",
    );
    expect(rows).toEqual([
      { email: "organizador.b@catraca.dev", role: "organizer", n: 1 },
      { email: "organizadora.a@catraca.dev", role: "organizer", n: 1 },
      { email: "participante@catraca.dev", role: "participant", n: 1 },
    ]);
    expect(CONTAS_DA_SEED).toHaveLength(3);
  });

  it("as credenciais continuam válidas depois de rodar de novo", async () => {
    await aplicarSeed(amb.db);
    for (const conta of Object.values(SEED)) {
      await expect(logado(amb.app, conta)).resolves.toBeTruthy();
    }
  });
});
