// F02-AC04 (R13) e CF01 (F01 → F02): cada organizador só vê e opera os próprios eventos.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEventoPelaInterface, dadosDeEvento } from "../helpers/eventos.js";
import { Navegador, SEED, logado } from "../helpers/navegador.js";

describe("F02 acesso por organizador", () => {
  let amb: Ambiente;
  let a: Navegador;
  let b: Navegador;
  let idDeA: string;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
    a = await logado(amb.app, SEED.organizadorA);
    b = await logado(amb.app, SEED.organizadorB);
    idDeA = await criarEventoPelaInterface(a, { nome: "Segredo da Ana" });
    await criarEventoPelaInterface(b, { nome: "Evento do Bruno" });
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("CF01: a lista mostra só os eventos do organizador logado", async () => {
    const listaA = await a.get("/organizador");
    expect(listaA.body).toContain("Segredo da Ana");
    expect(listaA.body).not.toContain("Evento do Bruno");
    const listaB = await b.get("/organizador");
    expect(listaB.body).toContain("Evento do Bruno");
    expect(listaB.body).not.toContain("Segredo da Ana");
  });

  it("a página de gestão de outro organizador responde 404 sem dados", async () => {
    const res = await b.get(`/organizador/eventos/${idDeA}`);
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain("Evento não encontrado");
    expect(res.body).not.toContain("Segredo da Ana");
    expect(res.body).not.toContain("Bar do Porão");
  });

  it("evento inexistente também responde 404", async () => {
    const res = await a.get("/organizador/eventos/evt_naoexiste");
    expect(res.statusCode).toBe(404);
  });

  it("outro organizador não edita nem publica", async () => {
    const edicao = await b.post(`/organizador/eventos/${idDeA}`, { ...dadosDeEvento({ nome: "Invadido" }) });
    expect(edicao.statusCode).toBe(404);
    const publicacao = await b.post(`/organizador/eventos/${idDeA}/publicar`);
    expect(publicacao.statusCode).toBe(404);
    const { rows } = await amb.db.query("SELECT name, status FROM events WHERE id = $1", [idDeA]);
    expect(rows[0]).toEqual({ name: "Segredo da Ana", status: "draft" });
  });

  it("CF01: participante recebe Acesso restrito e visitante vai ao login", async () => {
    const participante = await logado(amb.app, SEED.participante);
    for (const caminho of ["/organizador", `/organizador/eventos/${idDeA}`]) {
      const res = await participante.get(caminho);
      expect(res.statusCode).toBe(403);
      expect(res.body).not.toContain("Segredo da Ana");
      const visitante = await new Navegador(amb.app).get(caminho);
      expect(visitante.statusCode).toBe(303);
      expect(visitante.body).not.toContain("Segredo da Ana");
    }
    const criacao = await participante.post("/organizador/eventos", { ...dadosDeEvento() });
    expect(criacao.statusCode).toBe(403);
  });
});
