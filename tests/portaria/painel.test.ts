// F05-AC03 (R12, R05) e F05-AC04 (R12, R03): os seis números do painel, com ingressos em
// cada status e dos dois canais (vitrine e P03.2 com canal de parceiro), e a receita pelo
// preço pago. O laço do gateway fica desligado: o teste decide cada resposta (P03.4).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buscarEvento } from "../../src/eventos/repositorio.js";
import { calcularPainel } from "../../src/portaria/painel.js";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar, criarEventoPelaInterface, dadosDeEvento } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import {
  cancelarEventoNoBanco,
  codigoDoIngresso,
  comprarPeloParceiro,
  lerPainel,
  mensagemDoCheckInDoDono,
  mudarStatusNoBanco,
  painelEsperado,
  R10,
  responderGateway,
} from "../helpers/portaria.js";
import { CARTAO, comprarPelaVitrine } from "../helpers/vendas.js";

describe("F05 painel (R12)", () => {
  let amb: Ambiente;
  let a: Navegador;
  let p: Navegador;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
    a = await logado(amb.app, SEED.organizadorA);
    p = await logado(amb.app, SEED.participante);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  const painelDe = async (evento: string): Promise<Record<string, string>> => {
    const res = await a.get(`/organizador/eventos/${evento}`);
    expect(res.statusCode).toBe(200);
    return lerPainel(res.body);
  };

  it("evento sem ingressos: tudo zero e as vagas iguais à lotação", async () => {
    const rascunho = await criarEventoPelaInterface(a, { nome: "Sem Vendas", lotacao: "7" });
    expect(await painelDe(rascunho)).toEqual(
      painelEsperado({ confirmados: 0, pendentes: 0, checkIns: 0, vagas: 7, receita: "R$ 0,00", estornados: 0 }),
    );
  });

  it("os seis rótulos de R12, cada um ao lado do seu número, na ordem", async () => {
    const evento = await criarEventoPelaInterface(a, { nome: "Rótulos" });
    const corpo = (await a.get(`/organizador/eventos/${evento}`)).body;
    const linhas = [...corpo.matchAll(/<th[^>]*>([^<]+)<\/th><td data-painel="([a-z-]+)">/g)].map((m) => [m[1], m[2]]);
    expect(linhas).toEqual([
      ["Confirmados", "confirmados"],
      ["Pendentes", "pendentes"],
      ["Check-ins", "check-ins"],
      ["Vagas disponíveis", "vagas-disponiveis"],
      ["Receita", "receita"],
      ["Estornados", "estornados"],
    ]);
  });

  it("ingressos em cada status, dos dois canais, contados sem distinção", async () => {
    const evento = await criarEPublicar(a, { nome: "Painel Completo", lotacao: "10", preco: "100,00" });
    // Vitrine: dois confirmados (um com check-in), um pendente, um recusado.
    const v1 = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    const v2 = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);
    const v4 = await comprarPelaVitrine(p, evento, CARTAO.recusaRapido);
    await responderGateway(amb.db, v1, true);
    await responderGateway(amb.db, v2, true);
    await responderGateway(amb.db, v4, false);
    expect(await mensagemDoCheckInDoDono(a, evento, await codigoDoIngresso(amb.db, v1))).toBe(R10.liberada);
    // Parceiro: um confirmado, um pendente, um estornado e um cancelado (F06 simulado).
    const p1 = await comprarPeloParceiro(amb.db, amb.gateway, evento);
    await comprarPeloParceiro(amb.db, amb.gateway, evento, CARTAO.aprovaLento);
    const p3 = await comprarPeloParceiro(amb.db, amb.gateway, evento);
    const p4 = await comprarPeloParceiro(amb.db, amb.gateway, evento);
    await responderGateway(amb.db, p1, true);
    await responderGateway(amb.db, p3, true);
    await mudarStatusNoBanco(amb.db, p3, "refunded");
    await mudarStatusNoBanco(amb.db, p4, "cancelled");

    // Ocupadas = 3 confirmados + 2 pendentes = 5; receita = 3 × 100,00.
    const esperado = painelEsperado({ confirmados: 3, pendentes: 2, checkIns: 1, vagas: 5, receita: "R$ 300,00", estornados: 1 });
    expect(await painelDe(evento)).toEqual(esperado);

    const eventoLido = (await buscarEvento(amb.db, evento))!;
    expect(await calcularPainel(amb.db, eventoLido)).toEqual({
      confirmados: 3,
      pendentes: 2,
      checkIns: 1,
      vagasDisponiveis: 5,
      receitaCentavos: 30_000,
      estornados: 1,
    });
  });

  it("Check-ins conta só confirmados: um ingresso usado e depois estornado sai de Check-ins", async () => {
    const evento = await criarEPublicar(a, { nome: "Usado e Estornado", lotacao: "5" });
    const ids = [await comprarPelaVitrine(p, evento), await comprarPelaVitrine(p, evento)];
    for (const id of ids) {
      await responderGateway(amb.db, id, true);
      expect(await mensagemDoCheckInDoDono(a, evento, await codigoDoIngresso(amb.db, id))).toBe(R10.liberada);
    }
    expect(await painelDe(evento)).toEqual(
      painelEsperado({ confirmados: 2, pendentes: 0, checkIns: 2, vagas: 3, receita: "R$ 200,00", estornados: 0 }),
    );
    await mudarStatusNoBanco(amb.db, ids[0]!, "refunded");
    expect(await painelDe(evento)).toEqual(
      painelEsperado({ confirmados: 1, pendentes: 0, checkIns: 1, vagas: 4, receita: "R$ 100,00", estornados: 1 }),
    );
  });

  it("vagas disponíveis caem com pendentes e confirmados, voltam com a recusa e zeram no cancelamento (R05)", async () => {
    const evento = await criarEPublicar(a, { nome: "Vagas", lotacao: "3" });
    const confirmado = await comprarPelaVitrine(p, evento);
    const recusado = await comprarPelaVitrine(p, evento, CARTAO.recusaRapido);
    expect((await painelDe(evento))["vagas-disponiveis"]).toBe("1");
    await responderGateway(amb.db, confirmado, true);
    await responderGateway(amb.db, recusado, false);
    expect((await painelDe(evento))["vagas-disponiveis"]).toBe("2");

    await cancelarEventoNoBanco(amb.db, evento);
    expect((await painelDe(evento))["vagas-disponiveis"]).toBe("0");
  });

  it("F05-AC04: a receita soma o preço pago, mesmo depois de mudar o preço (R03)", async () => {
    const dados = { nome: "Preço Mudou", lotacao: "5", preco: "100,00" };
    const evento = await criarEPublicar(a, dados);
    const antes = await comprarPelaVitrine(p, evento);
    await responderGateway(amb.db, antes, true);

    const edicao = await a.post(`/organizador/eventos/${evento}`, { ...dadosDeEvento({ ...dados, preco: "150,00" }) });
    expect(edicao.statusCode, edicao.body).toBe(303);
    const depois = await comprarPeloParceiro(amb.db, amb.gateway, evento);
    await responderGateway(amb.db, depois, true);
    const pendenteNoPrecoNovo = await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);

    expect(await painelDe(evento)).toEqual(
      painelEsperado({ confirmados: 2, pendentes: 1, checkIns: 0, vagas: 2, receita: "R$ 250,00", estornados: 0 }),
    );

    // Baixar o preço também não reescreve o passado; o pendente só conta quando confirma.
    const baixa = await a.post(`/organizador/eventos/${evento}`, { ...dadosDeEvento({ ...dados, preco: "10,00" }) });
    expect(baixa.statusCode).toBe(303);
    await responderGateway(amb.db, pendenteNoPrecoNovo, true);
    expect((await painelDe(evento)).receita).toBe("R$ 400,00");
  });

  it("receita com milhar no formato brasileiro", async () => {
    const evento = await criarEPublicar(a, { nome: "Show Caro", lotacao: "2", preco: "1.234,56" });
    for (const id of [await comprarPelaVitrine(p, evento), await comprarPelaVitrine(p, evento)]) await responderGateway(amb.db, id, true);
    expect((await painelDe(evento)).receita).toBe("R$ 2.469,12");
  });
});
