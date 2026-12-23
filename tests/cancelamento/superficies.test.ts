// CF12 (F04 → F06) e CF13 (F05 → F06): o cancelamento em todas as superfícies.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { cancelarPelaInterface } from "../helpers/cancelamento.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { comprar, comprarPelaApi, consultar, esperarErro, eventoNaListagem, esperarStatusNaApi } from "../helpers/parceiros.js";
import { R10, codigoDoIngresso, lerPainel, mensagemDoCheckInDoDono, painelEsperado } from "../helpers/portaria.js";
import { CARTAO, comprarPelaVitrine, esperarStatus } from "../helpers/vendas.js";

describe("F06 cancelamento nas outras superfícies", () => {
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

  it("CF12: some da listagem da API, a compra responde 404 e a consulta mostra refunded e cancelled (R02, R11)", async () => {
    const evento = await criarEPublicar(a, { lotacao: "5" });
    const confirmado = await comprarPelaApi(amb.app, evento, CARTAO.aprovaRapido);
    await esperarStatusNaApi(amb.app, confirmado.ticketId, "confirmed");
    const pendente = await comprarPelaApi(amb.app, evento, CARTAO.aprovaLento);
    expect(await eventoNaListagem(amb.app, evento)).toBeDefined();

    await cancelarPelaInterface(a, evento);
    expect(await eventoNaListagem(amb.app, evento)).toBeUndefined();
    esperarErro(await comprar(amb.app, evento), 404, "event_not_available");
    expect((await consultar(amb.app, confirmado.ticketId)).json()).toMatchObject({ status: "refunded", eventId: evento });
    expect((await consultar(amb.app, pendente.ticketId)).json()).toMatchObject({ status: "cancelled", eventId: evento });

    // A aprovação lenta chega depois e não muda o pendente cancelado.
    await new Promise((r) => setTimeout(r, 2_500));
    expect((await consultar(amb.app, pendente.ticketId)).json()).toMatchObject({ status: "cancelled" });
  });

  it("CF13: no check-in, código válido → 'Evento cancelado'; o painel zera e conta os estornados (R10, R12)", async () => {
    const evento = await criarEPublicar(a, { lotacao: "5", preco: "50,00" });
    const comCheckIn = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    const semCheckIn = await comprarPelaApi(amb.app, evento, CARTAO.aprovaRapido);
    await esperarStatus(amb.db, comCheckIn, "confirmed");
    await esperarStatusNaApi(amb.app, semCheckIn.ticketId, "confirmed");
    await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);
    const codigo = await codigoDoIngresso(amb.db, comCheckIn);
    expect(await mensagemDoCheckInDoDono(a, evento, codigo)).toBe(R10.liberada);
    expect(lerPainel((await a.get(`/organizador/eventos/${evento}`)).body)).toEqual(
      painelEsperado({ confirmados: 2, pendentes: 1, checkIns: 1, vagas: 2, receita: "R$ 100,00", estornados: 0 }),
    );

    await cancelarPelaInterface(a, evento);
    expect(await mensagemDoCheckInDoDono(a, evento, semCheckIn.code)).toBe(R10.cancelado);
    expect(await mensagemDoCheckInDoDono(a, evento, codigo)).toBe(R10.cancelado);
    expect(await mensagemDoCheckInDoDono(a, evento, "ZZZZZZZZ")).toBe(R10.invalido);
    expect(lerPainel((await a.get(`/organizador/eventos/${evento}`)).body)).toEqual(
      painelEsperado({ confirmados: 0, pendentes: 0, checkIns: 0, vagas: 0, receita: "R$ 0,00", estornados: 2 }),
    );
  });
});
