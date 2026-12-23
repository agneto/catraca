// F02-AC02, AC03 e AC05: editar, publicar e mudar preço; cancelado é somente leitura.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar, criarEventoPelaInterface, dadosDeEvento, dataFutura, dataPassada } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";

describe("F02 edição e publicação", () => {
  let amb: Ambiente;
  let a: Navegador;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
    a = await logado(amb.app, SEED.organizadorA);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("edita os dados na página de gestão", async () => {
    const id = await criarEventoPelaInterface(a);
    const res = await a.post(`/organizador/eventos/${id}`, {
      ...dadosDeEvento({ nome: "Jazz no Porão II", inicio: dataFutura(40, "20:30"), lotacao: "3", preco: "150,00" }),
    });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe(`/organizador/eventos/${id}?aviso=salvo`);
    const { rows } = await amb.db.query("SELECT name, capacity, price_cents FROM events WHERE id = $1", [id]);
    expect(rows[0]).toEqual({ name: "Jazz no Porão II", capacity: 3, price_cents: 15000 });
  });

  it("data no passado também é rejeitada na edição (R01)", async () => {
    const id = await criarEventoPelaInterface(a);
    const res = await a.post(`/organizador/eventos/${id}`, { ...dadosDeEvento({ inicio: dataPassada(1) }) });
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain("A data de início precisa estar no futuro");
  });

  it("publica um rascunho e não publica duas vezes (R02, R04)", async () => {
    const id = await criarEventoPelaInterface(a);
    const res = await a.post(`/organizador/eventos/${id}/publicar`);
    expect(res.statusCode).toBe(303);
    const pagina = await a.get(String(res.headers.location));
    expect(pagina.body).toContain("Publicado");
    expect(pagina.body).not.toContain("Publicar evento");
    const de_novo = await a.post(`/organizador/eventos/${id}/publicar`);
    expect(de_novo.statusCode).toBe(409);
    expect(de_novo.body).toContain("O evento já está publicado");
  });

  it("muda o preço de um evento publicado (R03)", async () => {
    const id = await criarEPublicar(a, { preco: "100,00" });
    const res = await a.post(`/organizador/eventos/${id}`, { ...dadosDeEvento({ preco: "150,00" }) });
    expect(res.statusCode).toBe(303);
    const { rows } = await amb.db.query("SELECT price_cents, status FROM events WHERE id = $1", [id]);
    expect(rows[0]).toEqual({ price_cents: 15000, status: "published" });
  });

  it("evento cancelado é somente leitura (estado terminal; a transição é de F06)", async () => {
    const id = await criarEPublicar(a);
    await amb.db.query("UPDATE events SET status = 'cancelled' WHERE id = $1", [id]);
    const pagina = await a.get(`/organizador/eventos/${id}`);
    expect(pagina.body).toContain("Evento cancelado");
    expect(pagina.body).not.toContain("Salvar alterações");
    const edicao = await a.post(`/organizador/eventos/${id}`, { ...dadosDeEvento({ nome: "Outro nome" }) });
    expect(edicao.statusCode).toBe(409);
    expect(edicao.body).toContain("Evento cancelado não pode ser alterado");
    const publicacao = await a.post(`/organizador/eventos/${id}/publicar`);
    expect(publicacao.statusCode).toBe(409);
    const { rows } = await amb.db.query("SELECT name, status FROM events WHERE id = $1", [id]);
    expect(rows[0]).toEqual({ name: "Jazz no Porão", status: "cancelled" });
  });
});
