// F03-AC06 e CF04 (F02 → F03): lotação contra vagas ocupadas e preço vigente na compra.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar, dadosDeEvento } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { CARTAO, comprarPelaVitrine } from "../helpers/vendas.js";

describe("F03 lotação e preço na edição de F02", () => {
  let amb: Ambiente;
  let a: Navegador;
  let p: Navegador;
  beforeAll(async () => {
    // Gateway parado: os ingressos ficam pendentes e seguram a vaga durante o teste.
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
    a = await logado(amb.app, SEED.organizadorA);
    p = await logado(amb.app, SEED.participante);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("CF04: com 2 vagas ocupadas, a lotação não cai para 1, mas sobe para 3 (R03, R05)", async () => {
    const evento = await criarEPublicar(a, { nome: "Lotação", lotacao: "2" });
    await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);
    await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);

    const reduzir = await a.post(`/organizador/eventos/${evento}`, { ...dadosDeEvento({ nome: "Lotação", lotacao: "1" }) });
    expect(reduzir.statusCode).toBe(422);
    expect(reduzir.body).toContain("A lotação não pode ficar menor que as vagas ocupadas (2)");

    const igual = await a.post(`/organizador/eventos/${evento}`, { ...dadosDeEvento({ nome: "Lotação", lotacao: "2" }) });
    expect(igual.statusCode).toBe(303);
    const aumentar = await a.post(`/organizador/eventos/${evento}`, { ...dadosDeEvento({ nome: "Lotação", lotacao: "3" }) });
    expect(aumentar.statusCode).toBe(303);
    const { rows } = await amb.db.query("SELECT capacity FROM events WHERE id = $1", [evento]);
    expect(rows[0]).toEqual({ capacity: 3 });
  });

  it("CF04: preço mudado em F02 vale só para as compras seguintes (R03)", async () => {
    const evento = await criarEPublicar(a, { nome: "Preço", lotacao: "5", preco: "100,00" });
    const antes = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    expect((await a.post(`/organizador/eventos/${evento}`, { ...dadosDeEvento({ nome: "Preço", lotacao: "5", preco: "150,00" }) })).statusCode).toBe(303);
    const depois = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    const { rows } = await amb.db.query<{ id: string; price_cents: number }>(
      "SELECT id, price_cents FROM tickets WHERE id = ANY($1)",
      [[antes, depois]],
    );
    const preco = new Map(rows.map((r) => [r.id, r.price_cents]));
    expect(preco.get(antes)).toBe(10000);
    expect(preco.get(depois)).toBe(15000);
  });
});
