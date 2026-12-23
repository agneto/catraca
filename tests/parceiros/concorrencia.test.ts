// F04-AC03 (R07): 30 compras HTTP simultâneas num evento de lotação 5 dão exatamente
// 5 × 202 e 25 × 409, em rodadas repetidas, cada uma num evento novo. As requisições
// vão por HTTP de verdade (servidor aberto numa porta efêmera), como a rajada do contrato.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { comprarPorHttp, contarIngressos, eventoNaListagem, pedidoValido } from "../helpers/parceiros.js";
import { CARTAO, vagasOcupadas } from "../helpers/vendas.js";

const RODADAS = 10;
const SIMULTANEAS = 30;
const LOTACAO = 5;

describe("F04 concorrência na API (R07)", () => {
  let amb: Ambiente;
  let a: Navegador;
  let base: string;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
    base = await amb.app.listen({ host: "127.0.0.1", port: 0 });
    a = await logado(amb.app, SEED.organizadorA);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it(`${RODADAS} rodadas de ${SIMULTANEAS} compras HTTP simultâneas em lotação ${LOTACAO}: exatamente 5 × 202 e 25 × 409`, async () => {
    for (let rodada = 1; rodada <= RODADAS; rodada++) {
      const evento = await criarEPublicar(a, { nome: `Rajada API ${rodada}`, lotacao: String(LOTACAO) });
      const status = await Promise.all(
        Array.from({ length: SIMULTANEAS }, (_, i) =>
          comprarPorHttp(base, evento, pedidoValido({ buyerEmail: `carga${i}@example.com`, cardNumber: CARTAO.aprovaRapido })),
        ),
      );
      const contagem = { rodada, aceitas: status.filter((s) => s === 202).length, esgotadas: status.filter((s) => s === 409).length };
      expect(contagem).toEqual({ rodada, aceitas: LOTACAO, esgotadas: SIMULTANEAS - LOTACAO });
      expect(await contarIngressos(amb.db, evento)).toBe(LOTACAO);
      expect(await vagasOcupadas(amb.db, evento)).toBe(LOTACAO);
      expect((await eventoNaListagem(amb.app, evento))?.availableSeats).toBe(0);
    }
  });
});
