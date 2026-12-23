// F03-AC08 e P03.4: a tabela do gateway simulado e a regra de só mudar pendente.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GatewaySimulado, aplicarRespostaDoGateway, regraDoCartao, sortearAtraso } from "../../src/vendas/gateway.js";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { SEED, logado } from "../helpers/navegador.js";
import { CARTAO, comprarPelaVitrine, esperarStatus, statusDoIngresso } from "../helpers/vendas.js";

describe("F03 gateway simulado: tabela do brief", () => {
  it.each([
    ["4000000000000001", true, "rápido"],
    ["4000000000000002", false, "rápido"],
    ["4000000000000003", true, "lento"],
    ["4000000000000004", false, "lento"],
    ["4000000000007777", false, "rápido"],
  ])("%s → aprovado=%s, %s", (cartao, aprovado, velocidade) => {
    const regra = regraDoCartao(cartao);
    expect(regra.aprovado).toBe(aprovado);
    const [min, max] = regra.atrasoMs;
    if (velocidade === "rápido") {
      expect(min).toBeGreaterThanOrEqual(2_000);
      expect(max).toBeLessThanOrEqual(5_000);
    } else {
      expect(min).toBeGreaterThanOrEqual(30_000);
      expect(max).toBeLessThanOrEqual(40_000);
    }
  });

  it("o atraso sorteado fica na faixa no modo padrão (escala 1)", () => {
    for (let i = 0; i < 1000; i++) {
      const rapido = sortearAtraso(regraDoCartao(CARTAO.aprovaRapido).atrasoMs, 1);
      const lento = sortearAtraso(regraDoCartao(CARTAO.aprovaLento).atrasoMs, 1);
      expect(rapido).toBeGreaterThanOrEqual(2_000);
      expect(rapido).toBeLessThanOrEqual(5_000);
      expect(lento).toBeGreaterThanOrEqual(30_000);
      expect(lento).toBeLessThanOrEqual(40_000);
    }
  });
});

describe("F03 gateway simulado: entrega", () => {
  let amb: Ambiente;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("resposta que chega depois não muda ingresso que já saiu de pendente (R08, R11)", async () => {
    const a = await logado(amb.app, SEED.organizadorA);
    const p = await logado(amb.app, SEED.participante);
    const evento = await criarEPublicar(a);
    const ingresso = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    await amb.db.query("UPDATE tickets SET status = 'cancelled' WHERE id = $1", [ingresso]);
    expect(await aplicarRespostaDoGateway(amb.db, ingresso, true)).toBe(false);
    await amb.db.query("UPDATE gateway_requests SET respond_at = now() - interval '1 second' WHERE ticket_id = $1", [ingresso]);
    await amb.gateway.entregarRespostasVencidas();
    expect(await statusDoIngresso(amb.db, ingresso)).toBe("cancelled");
  });

  it("resposta vencida é entregue por outra instância (sobrevive a reinício), uma vez só", async () => {
    const a = await logado(amb.app, SEED.organizadorA);
    const p = await logado(amb.app, SEED.participante);
    const evento = await criarEPublicar(a);
    const ingresso = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    await amb.db.query("UPDATE gateway_requests SET respond_at = now() - interval '1 second' WHERE ticket_id = $1", [ingresso]);
    const outra1 = new GatewaySimulado(amb.db, { escala: 1, intervaloMs: 1000 });
    const outra2 = new GatewaySimulado(amb.db, { escala: 1, intervaloMs: 1000 });
    const [n1, n2] = await Promise.all([outra1.entregarRespostasVencidas(), outra2.entregarRespostasVencidas()]);
    expect(n1 + n2).toBe(1);
    expect(await statusDoIngresso(amb.db, ingresso)).toBe("confirmed");
  });

  it("o laço de entrega aplica as respostas sozinho quando iniciado", async () => {
    const a = await logado(amb.app, SEED.organizadorA);
    const p = await logado(amb.app, SEED.participante);
    const evento = await criarEPublicar(a);
    const ingresso = await comprarPelaVitrine(p, evento, CARTAO.recusaRapido);
    expect(await statusDoIngresso(amb.db, ingresso)).toBe("pending");
    amb.gateway.iniciar();
    await esperarStatus(amb.db, ingresso, "declined");
    await amb.gateway.parar();
  });
});
