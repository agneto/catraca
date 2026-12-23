// F04-AC01 (R02, R05) e CF05 (F02 → F04): GET /api/partner/events.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar, criarEventoPelaInterface, dataFutura, publicarPelaInterface } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { comprar, comprarPelaApi, esperarErro, eventoNaListagem, listar, type EventoListado } from "../helpers/parceiros.js";
import { CARTAO, comprarPelaVitrine, esperar, statusDoIngresso } from "../helpers/vendas.js";

describe("F04 listagem de eventos", () => {
  let amb: Ambiente;
  let a: Navegador;
  let p: Navegador;
  beforeAll(async () => {
    // Gateway parado: as compras ficam pendentes até o teste entregar as respostas.
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
    a = await logado(amb.app, SEED.organizadorA);
    p = await logado(amb.app, SEED.participante);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("CF05: rascunho de F02 fica fora; publicado aparece com exatamente os cinco campos (R02)", async () => {
    const inicio = dataFutura(30, "21:00");
    const id = await criarEventoPelaInterface(a, { nome: "Jazz na API", lotacao: "2", preco: "100,00", inicio });
    const antes = await listar(amb.app);
    expect(antes.statusCode).toBe(200);
    expect(antes.json<EventoListado[]>().map((e) => e.id)).not.toContain(id);

    await publicarPelaInterface(a, id);
    const depois = await listar(amb.app);
    expect(depois.statusCode).toBe(200);
    expect(depois.headers["content-type"]).toMatch(/^application\/json/);
    const evento = depois.json<EventoListado[]>().find((e) => e.id === id);
    expect(evento).toStrictEqual({
      id,
      name: "Jazz na API",
      startsAt: `${inicio}:00-03:00`,
      priceCents: 10000,
      availableSeats: 2,
    });
    expect(id).toMatch(/^evt_/);
  });

  it("CF05: o preço informado em F02 chega em centavos", async () => {
    const quebrado = await criarEPublicar(a, { nome: "Preço Quebrado", preco: "123,45" });
    const milhar = await criarEPublicar(a, { nome: "Preço Milhar", preco: "1.234,56" });
    expect((await eventoNaListagem(amb.app, quebrado))?.priceCents).toBe(12345);
    expect((await eventoNaListagem(amb.app, milhar))?.priceCents).toBe(123456);
  });

  it("startsAt é ISO 8601 com o fuso de São Paulo, também de madrugada", async () => {
    const inicio = dataFutura(45, "00:30");
    const id = await criarEPublicar(a, { nome: "Madrugada", inicio });
    expect((await eventoNaListagem(amb.app, id))?.startsAt).toBe(`${inicio}:00-03:00`);
  });

  it("lista em ordem de início", async () => {
    const depois = await criarEPublicar(a, { nome: "Ordem Depois", inicio: dataFutura(300, "20:00") });
    const antes = await criarEPublicar(a, { nome: "Ordem Antes", inicio: dataFutura(299, "20:00") });
    const ids = (await listar(amb.app)).json<EventoListado[]>().map((e) => e.id);
    expect(ids.indexOf(antes)).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf(antes)).toBeLessThan(ids.indexOf(depois));
    const inicios = (await listar(amb.app)).json<EventoListado[]>().map((e) => e.startsAt);
    expect(inicios).toEqual([...inicios].sort());
  });

  it("availableSeats cai com compra pendente, dos dois canais, e volta com a recusa (R05, R08)", async () => {
    const id = await criarEPublicar(a, { nome: "Vagas na API", lotacao: "3" });
    expect((await eventoNaListagem(amb.app, id))?.availableSeats).toBe(3);

    const recusado = (await comprarPelaApi(amb.app, id, CARTAO.recusaRapido)).ticketId;
    expect((await eventoNaListagem(amb.app, id))?.availableSeats).toBe(2);
    await comprarPelaVitrine(p, id, CARTAO.aprovaLento);
    expect((await eventoNaListagem(amb.app, id))?.availableSeats).toBe(1);

    // Entrega as respostas vencidas à mão (o laço está parado): a recusa libera a vaga.
    await esperar(async () => {
      await amb.gateway.entregarRespostasVencidas();
      return (await statusDoIngresso(amb.db, recusado)) === "declined";
    });
    expect((await eventoNaListagem(amb.app, id))?.availableSeats).toBe(2);
  });

  it("evento esgotado continua listado, com availableSeats 0 (R05)", async () => {
    const id = await criarEPublicar(a, { nome: "Lista Esgotada", lotacao: "1" });
    await comprarPelaApi(amb.app, id);
    expect((await eventoNaListagem(amb.app, id))?.availableSeats).toBe(0);
  });

  it("evento cancelado sai da listagem e não vende (R02)", async () => {
    const id = await criarEPublicar(a, { nome: "Lista Cancelada" });
    expect(await eventoNaListagem(amb.app, id)).toBeDefined();
    // O cancelamento é de F06; aqui o estado é posto direto no banco.
    await amb.db.query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [id]);
    expect(await eventoNaListagem(amb.app, id)).toBeUndefined();
    esperarErro(await comprar(amb.app, id), 404, "event_not_available");
  });
});
