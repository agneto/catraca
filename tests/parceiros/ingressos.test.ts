// F04-AC05 (R08) e CF06 (F03 → F04): GET /api/partner/tickets/{ticketId}.
// Nos gates o gateway roda a 5% do atraso do brief: rápido em 0,11–0,2 s, lento em 1,55–1,9 s.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { comprarPelaApi, consultar, esperarErro, esperarStatusNaApi } from "../helpers/parceiros.js";
import { CARTAO, comprarPelaVitrine } from "../helpers/vendas.js";

describe("F04 consulta de ingresso", () => {
  let amb: Ambiente;
  let a: Navegador;
  let p: Navegador;
  let evento: string;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
    a = await logado(amb.app, SEED.organizadorA);
    p = await logado(amb.app, SEED.participante);
    evento = await criarEPublicar(a, { nome: "Consulta na API", lotacao: "20" });
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("devolve exatamente ticketId, code, eventId, status e checkedIn", async () => {
    const compra = await comprarPelaApi(amb.app, evento, CARTAO.aprovaLento);
    const res = await consultar(amb.app, compra.ticketId);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    expect(res.json()).toStrictEqual({
      ticketId: compra.ticketId,
      code: compra.code,
      eventId: evento,
      status: "pending",
      checkedIn: false,
    });
  });

  it("final 0001: confirmed logo depois da compra (R08)", async () => {
    const compra = await comprarPelaApi(amb.app, evento, CARTAO.aprovaRapido);
    await esperarStatusNaApi(amb.app, compra.ticketId, "confirmed", 1_000);
    expect((await consultar(amb.app, compra.ticketId)).json()).toMatchObject({ code: compra.code, checkedIn: false });
  });

  it("finais 0002 e outro: declined logo depois da compra (R08)", async () => {
    for (const cartao of [CARTAO.recusaRapido, CARTAO.outroFinal]) {
      const compra = await comprarPelaApi(amb.app, evento, cartao);
      await esperarStatusNaApi(amb.app, compra.ticketId, "declined", 1_000);
    }
  });

  it("final 0004: fica pending pelo atraso longo e depois passa a declined (R08)", async () => {
    const inicio = Date.now();
    const compra = await comprarPelaApi(amb.app, evento, CARTAO.recusaLento);
    // O atraso lento começa em 1,55 s nesta escala; até 1 s, nada pode ter mudado.
    await new Promise((r) => setTimeout(r, Math.max(0, 1_000 - (Date.now() - inicio))));
    expect((await consultar(amb.app, compra.ticketId)).json()).toMatchObject({ status: "pending" });
    await esperarStatusNaApi(amb.app, compra.ticketId, "declined", 5_000);
  });

  it("CF06: ingresso comprado na vitrine é consultável pela API", async () => {
    const id = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    const res = await consultar(amb.app, id);
    expect(res.statusCode).toBe(200);
    const { rows } = await amb.db.query<{ code: string }>("SELECT code FROM tickets WHERE id = $1", [id]);
    expect(res.json()).toMatchObject({ ticketId: id, code: rows[0]!.code, eventId: evento, checkedIn: false });
    expect(["pending", "confirmed"]).toContain(res.json<{ status: string }>().status);
    await esperarStatusNaApi(amb.app, id, "confirmed", 1_000);
  });

  it("mostra o check-in e os demais status como estão no ingresso", async () => {
    const compra = await comprarPelaApi(amb.app, evento, CARTAO.aprovaRapido);
    await esperarStatusNaApi(amb.app, compra.ticketId, "confirmed", 1_000);
    // Check-in (F05) e cancelamento (F06) ainda não existem; o estado vai direto no banco.
    await amb.db.query("UPDATE tickets SET checked_in = true, checked_in_at = now() WHERE id = $1", [compra.ticketId]);
    expect((await consultar(amb.app, compra.ticketId)).json()).toMatchObject({ status: "confirmed", checkedIn: true });
    for (const status of ["refunded", "cancelled"]) {
      await amb.db.query("UPDATE tickets SET status = $2 WHERE id = $1", [compra.ticketId, status]);
      expect((await consultar(amb.app, compra.ticketId)).json()).toMatchObject({ status });
    }
  });

  it("ingresso inexistente: 404 ticket_not_found", async () => {
    esperarErro(await consultar(amb.app, "tkt_naoexiste"), 404, "ticket_not_found");
    esperarErro(await consultar(amb.app, "qualquer%20coisa"), 404, "ticket_not_found");
    esperarErro(await consultar(amb.app, "%00"), 404, "ticket_not_found");
    // O id de um evento não é id de ingresso.
    esperarErro(await consultar(amb.app, evento), 404, "ticket_not_found");
  });
});
