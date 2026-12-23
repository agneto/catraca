// F04-AC04 (P04.2): sem a chave certa, 401 nas três rotas, antes de qualquer outro erro.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chaveConfere } from "../../src/parceiros/autenticacao.js";
import { CHAVE_DO_PARCEIRO, criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { SEED, logado } from "../helpers/navegador.js";
import { PREFIXO, comprar, comprarPelaApi, consultar, esperarErro, listar, pedidoValido } from "../helpers/parceiros.js";
import { vagasOcupadas } from "../helpers/vendas.js";

describe("F04 autenticação por X-Api-Key", () => {
  let amb: Ambiente;
  let evento: string;
  let esgotado: string;
  let ingresso: string;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
    const a = await logado(amb.app, SEED.organizadorA);
    evento = await criarEPublicar(a, { nome: "Show da Chave", lotacao: "5" });
    esgotado = await criarEPublicar(a, { nome: "Show Esgotado da Chave", lotacao: "1" });
    ingresso = (await comprarPelaApi(amb.app, esgotado)).ticketId;
  });
  afterAll(async () => {
    await amb.fechar();
  });

  const CHAVES_RUINS: [string, string | null][] = [
    ["sem o cabeçalho", null],
    ["com a chave errada", "errada"],
    ["com a chave vazia", ""],
    ["com a chave em maiúsculas", CHAVE_DO_PARCEIRO.toUpperCase()],
    ["com só o começo da chave", CHAVE_DO_PARCEIRO.slice(0, -1)],
    ["com a chave e um caractere a mais", `${CHAVE_DO_PARCEIRO}x`],
  ];

  it.each(CHAVES_RUINS)("%s: 401 unauthorized nas três rotas", async (_caso, chave) => {
    esperarErro(await listar(amb.app, { chave }), 401, "unauthorized");
    esperarErro(await comprar(amb.app, evento, pedidoValido(), { chave }), 401, "unauthorized");
    esperarErro(await consultar(amb.app, ingresso, { chave }), 401, "unauthorized");
    expect(await vagasOcupadas(amb.db, evento)).toBe(0);
  });

  it("a chave vem antes do corpo, do evento e da vaga", async () => {
    const semChave = { chave: null };
    // corpo inválido para evento inexistente
    esperarErro(await comprar(amb.app, "evt_naoexiste", { cardNumber: "123" }, semChave), 401, "unauthorized");
    // corpo que não é JSON, corpo vazio e sem corpo
    esperarErro(await comprar(amb.app, evento, "xyz", semChave), 401, "unauthorized");
    esperarErro(await comprar(amb.app, evento, "", semChave), 401, "unauthorized");
    esperarErro(await comprar(amb.app, evento, undefined, { chave: null, tipo: null }), 401, "unauthorized");
    // evento em rascunho/inexistente e evento esgotado
    esperarErro(await comprar(amb.app, "evt_naoexiste", pedidoValido(), { chave: "errada" }), 401, "unauthorized");
    esperarErro(await comprar(amb.app, esgotado, pedidoValido(), { chave: "errada" }), 401, "unauthorized");
    // ingresso inexistente
    esperarErro(await consultar(amb.app, "tkt_naoexiste", semChave), 401, "unauthorized");
    expect(await vagasOcupadas(amb.db, esgotado)).toBe(1);
  });

  it("com a chave certa as três rotas respondem", async () => {
    expect((await listar(amb.app)).statusCode).toBe(200);
    expect((await consultar(amb.app, ingresso)).statusCode).toBe(200);
    expect((await comprar(amb.app, evento)).statusCode).toBe(202);
  });

  it("rota inexistente sob o prefixo também exige a chave", async () => {
    const semChave = await amb.app.inject({ method: "GET", url: `${PREFIXO}/nada` });
    esperarErro(semChave, 401, "unauthorized");
    const comChave = await amb.app.inject({ method: "GET", url: `${PREFIXO}/nada`, headers: { "x-api-key": CHAVE_DO_PARCEIRO } });
    expect(comChave.statusCode).toBe(404);
  });

  it("a comparação da chave olha o conteúdo inteiro", () => {
    expect(chaveConfere(CHAVE_DO_PARCEIRO, CHAVE_DO_PARCEIRO)).toBe(true);
    expect(chaveConfere("catraca-parceiro-dema", CHAVE_DO_PARCEIRO)).toBe(false);
    expect(chaveConfere(undefined, CHAVE_DO_PARCEIRO)).toBe(false);
    expect(chaveConfere(["a", "b"], CHAVE_DO_PARCEIRO)).toBe(false);
    // Uma chave configurada vazia não deixa ninguém entrar.
    expect(chaveConfere("", "")).toBe(false);
  });
});
