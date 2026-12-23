// F04-AC02 (R06), F04-AC03 (R07), F04-AC04 e CF05 (F02 → F04):
// POST /api/partner/events/{eventId}/purchases e a ordem dos erros (corpo → evento → vaga).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar, criarEventoPelaInterface, publicarPelaInterface } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { comprar, comprarPelaApi, contarIngressos, esperarErro, pedidoValido } from "../helpers/parceiros.js";
import { CARTAO, esperarStatus, statusDoIngresso } from "../helpers/vendas.js";

describe("F04 compra pela API", () => {
  let amb: Ambiente;
  let a: Navegador;
  let evento: string;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
    a = await logado(amb.app, SEED.organizadorA);
    evento = await criarEPublicar(a, { nome: "Compra na API", lotacao: "50", preco: "80,00" });
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("corpo válido: 202 com ticketId, code e status pending, sem esperar o gateway (R06)", async () => {
    const inicio = Date.now();
    const res = await comprar(amb.app, evento, pedidoValido({ cardNumber: CARTAO.aprovaLento, buyerEmail: "t2@example.com" }));
    expect(Date.now() - inicio).toBeLessThan(1_000);
    expect(res.statusCode).toBe(202);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    const corpo = res.json<Record<string, unknown>>();
    expect(corpo).toStrictEqual({
      ticketId: expect.stringMatching(/^tkt_[a-z2-7]+$/),
      code: expect.stringMatching(/^[A-Z2-9]{8}$/),
      status: "pending",
    });

    const { rows } = await amb.db.query(
      "SELECT code, status, channel, buyer_user_id, buyer_email, price_cents, card_last4 FROM tickets WHERE id = $1",
      [corpo.ticketId],
    );
    expect(rows[0]).toEqual({
      code: corpo.code,
      status: "pending",
      channel: "partner",
      buyer_user_id: null,
      buyer_email: "t2@example.com",
      price_cents: 8000,
      card_last4: "0003",
    });
    await esperarStatus(amb.db, String(corpo.ticketId), "confirmed");
  });

  it("aceita application/json com charset e e-mail com 254 caracteres", async () => {
    const res = await comprar(amb.app, evento, pedidoValido(), { tipo: "application/json; charset=utf-8" });
    expect(res.statusCode, res.body).toBe(202);
    const email = `${"a".repeat(242)}@example.com`;
    expect(email).toHaveLength(254);
    expect((await comprar(amb.app, evento, pedidoValido({ buyerEmail: email }))).statusCode).toBe(202);
  });

  const CORPOS_INVALIDOS: [string, unknown][] = [
    ['"cardNumber":"123"', pedidoValido({ cardNumber: "123" })],
    ["cartão com 15 dígitos", pedidoValido({ cardNumber: "400000000000001" })],
    ["cartão com 17 dígitos", pedidoValido({ cardNumber: "40000000000000011" })],
    ["cartão com espaços", pedidoValido({ cardNumber: "4000 0000 0000 0001" })],
    ["cartão com traços", pedidoValido({ cardNumber: "4000-0000-0000-0001" })],
    ["cartão com letra", pedidoValido({ cardNumber: "400000000000000a" })],
    ["cartão como número", pedidoValido({ cardNumber: 4000000000000001 })],
    ["sem cardNumber", { buyerEmail: "ana@example.com" }],
    ['"buyerEmail":"nao-e-email"', pedidoValido({ buyerEmail: "nao-e-email" })],
    ["e-mail sem domínio", pedidoValido({ buyerEmail: "ana@" })],
    ["e-mail sem .tld", pedidoValido({ buyerEmail: "ana@example" })],
    ["e-mail com espaço", pedidoValido({ buyerEmail: "ana maria@example.com" })],
    ["e-mail com espaço na ponta", pedidoValido({ buyerEmail: " ana@example.com" })],
    ["e-mail com dois @", pedidoValido({ buyerEmail: "ana@@example.com" })],
    ["e-mail com caractere de controle", pedidoValido({ buyerEmail: "ana\u0000@example.com" })],
    ["e-mail com 255 caracteres", pedidoValido({ buyerEmail: `${"a".repeat(243)}@example.com` })],
    ["e-mail como número", pedidoValido({ buyerEmail: 123 })],
    ["e-mail nulo", pedidoValido({ buyerEmail: null })],
    ["sem buyerEmail", { cardNumber: CARTAO.aprovaRapido }],
    ["corpo {}", {}],
    ["corpo lista", [pedidoValido()]],
    ["corpo null", "null"],
    ["corpo texto JSON", '"texto"'],
    ["corpo que não é JSON (xyz)", "xyz"],
    ["JSON cortado", '{"buyerEmail":"ana@example.com",'],
    ["corpo vazio", ""],
  ];

  it.each(CORPOS_INVALIDOS)("%s: 422 invalid_request, sem criar ingresso", async (_caso, corpo) => {
    const antes = await contarIngressos(amb.db, evento);
    esperarErro(await comprar(amb.app, evento, corpo), 422, "invalid_request");
    expect(await contarIngressos(amb.db, evento)).toBe(antes);
  });

  it("corpo que não vem em JSON é inválido, mesmo com os campos certos", async () => {
    const antes = await contarIngressos(amb.db, evento);
    const form = new URLSearchParams({ buyerEmail: "ana@example.com", cardNumber: CARTAO.aprovaRapido }).toString();
    esperarErro(await comprar(amb.app, evento, form, { tipo: "application/x-www-form-urlencoded" }), 422, "invalid_request");
    esperarErro(await comprar(amb.app, evento, JSON.stringify(pedidoValido()), { tipo: "text/plain" }), 422, "invalid_request");
    esperarErro(await comprar(amb.app, evento, "<compra/>", { tipo: "application/xml" }), 422, "invalid_request");
    esperarErro(await comprar(amb.app, evento, JSON.stringify(pedidoValido()), { tipo: null }), 422, "invalid_request");
    esperarErro(await comprar(amb.app, evento, undefined, { tipo: null }), 422, "invalid_request");
    expect(await contarIngressos(amb.db, evento)).toBe(antes);
  });

  it("o corpo vem antes do evento e da vaga: 422, não 404 nem 409", async () => {
    const rascunho = await criarEventoPelaInterface(a, { nome: "Rascunho com Corpo Ruim" });
    const lotado = await criarEPublicar(a, { nome: "Lotado com Corpo Ruim", lotacao: "1" });
    await comprarPelaApi(amb.app, lotado);
    for (const alvo of ["evt_naoexiste", rascunho, lotado]) {
      esperarErro(await comprar(amb.app, alvo, pedidoValido({ cardNumber: "123" })), 422, "invalid_request");
      esperarErro(await comprar(amb.app, alvo, "xyz"), 422, "invalid_request");
    }
  });

  it("CF05: evento inexistente ou em rascunho de F02 → 404 event_not_available; publicado, vende", async () => {
    esperarErro(await comprar(amb.app, "evt_naoexiste"), 404, "event_not_available");
    esperarErro(await comprar(amb.app, "qualquer%20coisa"), 404, "event_not_available");
    const rascunho = await criarEventoPelaInterface(a, { nome: "Rascunho na API" });
    esperarErro(await comprar(amb.app, rascunho), 404, "event_not_available");
    expect(await contarIngressos(amb.db, rascunho)).toBe(0);

    await publicarPelaInterface(a, rascunho);
    expect((await comprar(amb.app, rascunho)).statusCode).toBe(202);
  });

  it("sem vaga: 409 sold_out e o evento fica com 1 ingresso (R07)", async () => {
    const id = await criarEPublicar(a, { nome: "Uma Vaga na API", lotacao: "1" });
    await comprarPelaApi(amb.app, id, CARTAO.aprovaRapido);
    esperarErro(await comprar(amb.app, id), 409, "sold_out");
    esperarErro(await comprar(amb.app, id, pedidoValido({ buyerEmail: "outra@example.com" })), 409, "sold_out");
    expect(await contarIngressos(amb.db, id)).toBe(1);
  });

  it("a pendente ocupa a vaga; a recusa a libera e a API volta a vender (R05, R08)", async () => {
    const id = await criarEPublicar(a, { nome: "Vaga Liberada", lotacao: "1" });
    const recusado = await comprarPelaApi(amb.app, id, CARTAO.recusaRapido);
    expect(await statusDoIngresso(amb.db, recusado.ticketId)).toBe("pending");
    esperarErro(await comprar(amb.app, id), 409, "sold_out");
    await esperarStatus(amb.db, recusado.ticketId, "declined");
    expect((await comprar(amb.app, id)).statusCode).toBe(202);
  });
});
