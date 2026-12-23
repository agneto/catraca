// F06-AC01, AC04 e CF10 (F02 → F06): a transição irreversível e a página de gestão.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { MENSAGEM_SO_PUBLICADOS, cancelarPelaInterface, secaoDeCancelamento } from "../helpers/cancelamento.js";
import { criarEPublicar, criarEventoPelaInterface, dadosDeEvento } from "../helpers/eventos.js";
import { Navegador, SEED, logado } from "../helpers/navegador.js";

describe("F06 cancelamento: transição e página de gestão", () => {
  let amb: Ambiente;
  let a: Navegador;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
    a = await logado(amb.app, SEED.organizadorA);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("publicado oferece 'Cancelar evento'; rascunho não oferece", async () => {
    const publicado = await criarEPublicar(a);
    expect(secaoDeCancelamento((await a.get(`/organizador/eventos/${publicado}`)).body)).toContain(
      `action="/organizador/eventos/${publicado}/cancelar"`,
    );
    const rascunho = await criarEventoPelaInterface(a);
    const secao = secaoDeCancelamento((await a.get(`/organizador/eventos/${rascunho}`)).body);
    expect(secao).not.toContain("/cancelar");
    expect(secao).toContain(MENSAGEM_SO_PUBLICADOS);
  });

  it("CF10: cancelado sai da vitrine e a página de F02 fica só de leitura (R11)", async () => {
    const id = await criarEPublicar(a, { nome: "Show Cancelável" });
    expect((await new Navegador(amb.app).get("/")).body).toContain("Show Cancelável");

    await cancelarPelaInterface(a, id);
    const pagina = (await a.get(`/organizador/eventos/${id}`)).body;
    expect(pagina).toContain("Evento cancelado");
    expect(pagina).not.toContain(`action="/organizador/eventos/${id}"`);
    expect(pagina).not.toContain(`/organizador/eventos/${id}/publicar`);
    expect(pagina).not.toContain(`/organizador/eventos/${id}/cancelar`);
    expect((await new Navegador(amb.app).get("/")).body).not.toContain("Show Cancelável");

    const editar = await a.post(`/organizador/eventos/${id}`, { ...dadosDeEvento({ nome: "Outro nome" }) });
    expect(editar.statusCode).toBe(409);
    expect(editar.body).toContain("Evento cancelado não pode ser alterado");
    const publicar = await a.post(`/organizador/eventos/${id}/publicar`);
    expect(publicar.statusCode).toBe(409);
    expect(publicar.body).toContain("Evento cancelado não pode ser alterado");
    const { rows } = await amb.db.query("SELECT name, status FROM events WHERE id = $1", [id]);
    expect(rows[0]).toEqual({ name: "Show Cancelável", status: "cancelled" });
  });

  it("cancelar de novo é recusado, e o evento continua cancelado (irreversível)", async () => {
    const id = await criarEPublicar(a);
    await cancelarPelaInterface(a, id);
    const deNovo = await a.post(`/organizador/eventos/${id}/cancelar`);
    expect(deNovo.statusCode).toBe(409);
    expect(deNovo.body).toContain(MENSAGEM_SO_PUBLICADOS);
  });

  it("rascunho não pode ser cancelado (F06-AC04)", async () => {
    const id = await criarEventoPelaInterface(a);
    const res = await a.post(`/organizador/eventos/${id}/cancelar`);
    expect(res.statusCode).toBe(409);
    expect(res.body).toContain(MENSAGEM_SO_PUBLICADOS);
    const { rows } = await amb.db.query("SELECT status, cancelled_at FROM events WHERE id = $1", [id]);
    expect(rows[0]).toEqual({ status: "draft", cancelled_at: null });
  });

  it("só o dono cancela: outro organizador 404, participante 403, visitante vai ao login (R13)", async () => {
    const id = await criarEPublicar(a, { nome: "Evento da Ana" });
    const b = await logado(amb.app, SEED.organizadorB);
    const deB = await b.post(`/organizador/eventos/${id}/cancelar`);
    expect(deB.statusCode).toBe(404);
    expect(deB.body).not.toContain("Evento da Ana");
    const p = await logado(amb.app, SEED.participante);
    expect((await p.post(`/organizador/eventos/${id}/cancelar`)).statusCode).toBe(403);
    const visitante = await new Navegador(amb.app).post(`/organizador/eventos/${id}/cancelar`);
    expect(visitante.statusCode).toBe(303);
    expect(visitante.headers.location).toContain("/entrar");
    const { rows } = await amb.db.query("SELECT status FROM events WHERE id = $1", [id]);
    expect(rows[0]).toEqual({ status: "published" });
  });
});
