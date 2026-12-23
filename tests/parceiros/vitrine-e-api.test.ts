// CF06 (F03 → F04, R05, R06, R07): a vitrine e a API disputam as mesmas vagas,
// e os ingressos de um canal são vistos pelo outro.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import {
  comprar,
  comprarPelaApi,
  consultar,
  contarIngressos,
  esperarErro,
  esperarStatusNaApi,
  eventoNaListagem,
  pedidoValido,
} from "../helpers/parceiros.js";
import { CARTAO, comprarPelaVitrine } from "../helpers/vendas.js";

/** O trecho da vitrine com o cartão do evento. */
async function cartaoNaVitrine(nav: Navegador, eventoId: string): Promise<string> {
  const corpo = (await nav.get("/")).body;
  const inicio = corpo.indexOf(`id="${eventoId}"`);
  expect(inicio, "evento fora da vitrine").toBeGreaterThanOrEqual(0);
  const resto = corpo.slice(inicio);
  return resto.slice(0, resto.indexOf("</article>"));
}

describe("CF06 vitrine (F03) e API (F04) nas mesmas vagas", () => {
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

  it("compra pela API reduz as vagas da vitrine; a vitrine esgota e a API responde 409", async () => {
    const id = await criarEPublicar(a, { nome: "Dois Canais", lotacao: "2" });
    await comprarPelaApi(amb.app, id, CARTAO.aprovaRapido);
    expect(await cartaoNaVitrine(p, id)).toContain("Vagas disponíveis: 1");
    expect((await eventoNaListagem(amb.app, id))?.availableSeats).toBe(1);

    const daVitrine = await comprarPelaVitrine(p, id, CARTAO.aprovaRapido);
    expect(await cartaoNaVitrine(p, id)).toContain("Ingressos esgotados");
    expect((await eventoNaListagem(amb.app, id))?.availableSeats).toBe(0);
    esperarErro(await comprar(amb.app, id), 409, "sold_out");
    expect(await contarIngressos(amb.db, id)).toBe(2);

    const consulta = await consultar(amb.app, daVitrine);
    expect(consulta.statusCode).toBe(200);
    expect(consulta.json()).toMatchObject({ ticketId: daVitrine, eventId: id, checkedIn: false });
    expect(["pending", "confirmed"]).toContain(consulta.json<{ status: string }>().status);
  });

  it("lotação esgotada só por compras da vitrine: a API responde 409 sold_out", async () => {
    const id = await criarEPublicar(a, { nome: "Esgotado na Vitrine", lotacao: "2" });
    await comprarPelaVitrine(p, id, CARTAO.aprovaRapido);
    await comprarPelaVitrine(p, id, CARTAO.aprovaLento);
    esperarErro(await comprar(amb.app, id), 409, "sold_out");
  });

  it("compra da API esgota e a vitrine recusa com 'Ingressos esgotados'", async () => {
    const id = await criarEPublicar(a, { nome: "Esgotado na API", lotacao: "1" });
    await comprarPelaApi(amb.app, id);
    const tentativa = await p.post(`/eventos/${id}/comprar`, { cartao: CARTAO.aprovaRapido });
    expect(tentativa.statusCode).toBe(409);
    expect(tentativa.body).toContain("Ingressos esgotados");
  });

  it("recusa do gateway numa compra da vitrine aparece como declined na API", async () => {
    const id = await criarEPublicar(a, { nome: "Recusa na Vitrine" });
    const ingresso = await comprarPelaVitrine(p, id, CARTAO.recusaRapido);
    await esperarStatusNaApi(amb.app, ingresso, "declined", 5_000);
    expect((await eventoNaListagem(amb.app, id))?.availableSeats).toBe(2);
  });

  it("compras simultâneas pelos dois canais nunca passam da lotação (R07)", async () => {
    for (let rodada = 1; rodada <= 5; rodada++) {
      const id = await criarEPublicar(a, { nome: `Dois Canais Simultâneos ${rodada}`, lotacao: "5" });
      const pelaApi = Array.from({ length: 15 }, (_, i) =>
        comprar(amb.app, id, pedidoValido({ buyerEmail: `misto${i}@example.com`, cardNumber: CARTAO.aprovaLento })),
      );
      const pelaVitrine = Array.from({ length: 15 }, () => p.post(`/eventos/${id}/comprar`, { cartao: CARTAO.aprovaLento }));
      const respostas = await Promise.all([...pelaApi, ...pelaVitrine]);
      const aceitas = respostas.filter((r) => r.statusCode === 202 || r.statusCode === 303).length;
      const esgotadas = respostas.filter((r) => r.statusCode === 409).length;
      expect({ rodada, aceitas, esgotadas }).toEqual({ rodada, aceitas: 5, esgotadas: 25 });
      expect(await contarIngressos(amb.db, id)).toBe(5);
    }
  });
});
