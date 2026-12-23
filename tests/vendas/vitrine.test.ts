// F03-AC01, AC04 e CF03 (F02 → F03): o que aparece na vitrine.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEventoPelaInterface, publicarPelaInterface } from "../helpers/eventos.js";
import { Navegador, SEED, logado } from "../helpers/navegador.js";
import { CARTAO, comprarPelaVitrine, vagasOcupadas } from "../helpers/vendas.js";

describe("F03 vitrine", () => {
  let amb: Ambiente;
  let a: Navegador;
  let p: Navegador;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
    a = await logado(amb.app, SEED.organizadorA);
    p = await logado(amb.app, SEED.participante);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("CF03: rascunho de F02 fica fora; depois de publicado, aparece com as vagas (R02)", async () => {
    const id = await criarEventoPelaInterface(a, { nome: "Rascunho Secreto", lotacao: "2" });
    expect((await new Navegador(amb.app).get("/")).body).not.toContain("Rascunho Secreto");
    await publicarPelaInterface(a, id);
    const vitrine = (await new Navegador(amb.app).get("/")).body;
    expect(vitrine).toContain("Rascunho Secreto");
    expect(vitrine).toMatch(/Rascunho Secreto[\s\S]*R\$ 100,00 · Vagas disponíveis: 2/);
  });

  it("cada papel vê a sua forma de comprar", async () => {
    const id = await criarEventoPelaInterface(a, { nome: "Por Papel" });
    await publicarPelaInterface(a, id);
    expect((await new Navegador(amb.app).get("/")).body).toContain("para comprar");
    expect((await p.get("/")).body).toContain(`action="/eventos/${id}/comprar"`);
    expect((await a.get("/")).body).toContain("Compras são feitas com uma conta de participante.");
  });

  it("sem vaga: 'Ingressos esgotados' no lugar da compra e como resposta à tentativa (R07)", async () => {
    const id = await criarEventoPelaInterface(a, { nome: "Uma Vaga", lotacao: "1" });
    await publicarPelaInterface(a, id);
    await comprarPelaVitrine(p, id, CARTAO.aprovaRapido);

    const vitrine = (await p.get("/")).body;
    const cartao = vitrine.slice(vitrine.indexOf(`id="${id}"`));
    expect(cartao.slice(0, cartao.indexOf("</article>"))).toContain("Ingressos esgotados");
    expect(cartao.slice(0, cartao.indexOf("</article>"))).not.toContain("Comprar ingresso");

    const tentativa = await p.post(`/eventos/${id}/comprar`, { cartao: CARTAO.aprovaRapido });
    expect(tentativa.statusCode).toBe(409);
    expect(tentativa.body).toContain("Ingressos esgotados");
    expect(await vagasOcupadas(amb.db, id)).toBe(1);
  });
});
