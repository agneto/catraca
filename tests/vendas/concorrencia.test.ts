// F03-AC05 (R07): compras simultâneas nunca passam da lotação. Rodadas repetidas,
// cada uma num evento novo, como pede o brief.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comprarIngresso } from "../../src/vendas/compra.js";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar, dadosDeEvento } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { CARTAO, vagasOcupadas } from "../helpers/vendas.js";

describe("F03 concorrência (R07)", () => {
  let amb: Ambiente;
  let a: Navegador;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
    a = await logado(amb.app, SEED.organizadorA);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("10 rodadas de 30 compras simultâneas em lotação 5: exatamente 5 vendidas", async () => {
    for (let rodada = 1; rodada <= 10; rodada++) {
      const evento = await criarEPublicar(a, { nome: `Rajada ${rodada}`, lotacao: "5" });
      const resultados = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          comprarIngresso(amb.db, amb.gateway, {
            eventoId: evento,
            canal: "partner",
            compradorId: null,
            compradorEmail: `carga${i}@example.com`,
            cartao: CARTAO.aprovaRapido,
          }),
        ),
      );
      const vendidas = resultados.filter((r) => r.ok).length;
      const esgotadas = resultados.filter((r) => !r.ok && r.motivo === "esgotado").length;
      expect({ rodada, vendidas, esgotadas }).toEqual({ rodada, vendidas: 5, esgotadas: 25 });
      expect(await vagasOcupadas(amb.db, evento)).toBe(5);
    }
  });

  it("compras simultâneas com redução de lotação: ocupadas nunca passam da lotação (R03, R07)", async () => {
    for (let rodada = 1; rodada <= 5; rodada++) {
      const evento = await criarEPublicar(a, { nome: `Mista ${rodada}`, lotacao: "10" });
      const compras = Array.from({ length: 20 }, (_, i) =>
        comprarIngresso(amb.db, amb.gateway, {
          eventoId: evento,
          canal: "partner",
          compradorId: null,
          compradorEmail: `mista${i}@example.com`,
          cartao: CARTAO.aprovaRapido,
        }),
      );
      const reducoes = [4, 6, 8].map((lotacao) =>
        a.post(`/organizador/eventos/${evento}`, { ...dadosDeEvento({ nome: `Mista ${rodada}`, lotacao: String(lotacao) }) }),
      );
      await Promise.all([...compras, ...reducoes]);
      const { rows } = await amb.db.query<{ capacity: number }>("SELECT capacity FROM events WHERE id = $1", [evento]);
      expect(await vagasOcupadas(amb.db, evento)).toBeLessThanOrEqual(rows[0]!.capacity);
    }
  });
});
