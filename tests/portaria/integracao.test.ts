// CF09 (F03 → F05, R10, R12): ingressos criados pela compra de F03, com o gateway simulado
// ligado (na escala dos gates), aparecem no painel com os números certos; o pendente dá
// "Ingresso não confirmado", o confirmado "Entrada liberada"; a receita usa o preço que
// F03 gravou em cada ingresso.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar, dadosDeEvento } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { R10, codigoDoIngresso, lerPainel, mensagemDoCheckInDoDono, painelEsperado } from "../helpers/portaria.js";
import { CARTAO, comprarPelaVitrine, esperarStatus, statusDoIngresso } from "../helpers/vendas.js";

describe("CF09: compra de F03 no painel e no check-in de F05", () => {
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

  const painelDe = async (evento: string): Promise<Record<string, string>> => lerPainel((await a.get(`/organizador/eventos/${evento}`)).body);

  it("pendente → Ingresso não confirmado; confirmado → Entrada liberada; painel e receita acompanham", async () => {
    const dados = { nome: "Integração Vitrine", lotacao: "5", preco: "100,00" };
    const evento = await criarEPublicar(a, dados);

    // Lento (0003) fica pendente por mais de 1,5 s na escala dos gates; os rápidos respondem antes.
    const lento = await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);
    const aprovado = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    const recusado = await comprarPelaVitrine(p, evento, CARTAO.recusaRapido);
    const codigoLento = await codigoDoIngresso(amb.db, lento);
    expect((await p.get("/meus-ingressos")).body).toContain(codigoLento);

    expect(await statusDoIngresso(amb.db, lento)).toBe("pending");
    expect(await mensagemDoCheckInDoDono(a, evento, codigoLento)).toBe(R10.naoConfirmado);

    await esperarStatus(amb.db, aprovado, "confirmed");
    await esperarStatus(amb.db, recusado, "declined");
    expect(await statusDoIngresso(amb.db, lento)).toBe("pending");
    expect(await painelDe(evento)).toEqual(
      painelEsperado({ confirmados: 1, pendentes: 1, checkIns: 0, vagas: 3, receita: "R$ 100,00", estornados: 0 }),
    );

    expect(await mensagemDoCheckInDoDono(a, evento, await codigoDoIngresso(amb.db, aprovado))).toBe(R10.liberada);
    expect(await mensagemDoCheckInDoDono(a, evento, await codigoDoIngresso(amb.db, recusado))).toBe(R10.naoConfirmado);

    // Preço novo vale só para a compra seguinte (R03); a receita soma o que cada um pagou.
    const edicao = await a.post(`/organizador/eventos/${evento}`, { ...dadosDeEvento({ ...dados, preco: "150,00" }) });
    expect(edicao.statusCode).toBe(303);
    const depois = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    await esperarStatus(amb.db, depois, "confirmed");
    await esperarStatus(amb.db, lento, "confirmed");

    expect(await mensagemDoCheckInDoDono(a, evento, codigoLento)).toBe(R10.liberada);
    expect(await painelDe(evento)).toEqual(
      painelEsperado({ confirmados: 3, pendentes: 0, checkIns: 2, vagas: 2, receita: "R$ 350,00", estornados: 0 }),
    );
  });
});
