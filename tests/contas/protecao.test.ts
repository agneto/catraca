// F01-AC03: área de organizador fechada para visitante e participante; exigirParticipante.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarApp } from "../../src/app.js";
import { exigirParticipante } from "../../src/contas/protecao.js";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { Navegador, SEED, logado } from "../helpers/navegador.js";

describe("F01 proteção por papel", () => {
  let amb: Ambiente;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it.each(["/organizador", "/organizador/eventos/qualquer", "/organizador/eventos/x/check-in"])(
    "visitante em %s vai para o login, sem dados da área",
    async (caminho) => {
      const res = await new Navegador(amb.app).get(caminho);
      expect(res.statusCode).toBe(303);
      expect(res.headers.location).toBe(`/entrar?voltar=${encodeURIComponent(caminho)}`);
      expect(res.body).not.toContain("Área do organizador");
    },
  );

  it.each(["/organizador", "/organizador/eventos/qualquer"])("participante em %s recebe Acesso restrito", async (caminho) => {
    const nav = await logado(amb.app, SEED.participante);
    const res = await nav.get(caminho);
    expect(res.statusCode).toBe(403);
    expect(res.body).toContain("Acesso restrito");
    expect(res.body).not.toContain(SEED.organizadorA.nome);
    expect(res.body).not.toContain("Olá,");
  });

  it("organizador entra na área", async () => {
    const nav = await logado(amb.app, SEED.organizadorA);
    const res = await nav.get("/organizador");
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("Área do organizador");
    expect(res.body).toContain(SEED.organizadorA.nome);
  });

  it("o prefixo não pega caminhos parecidos", async () => {
    const res = await new Navegador(amb.app).get("/organizadores-famosos");
    expect(res.statusCode).toBe(404);
  });

  describe("exigirParticipante", () => {
    it("deixa o participante passar e barra organizador e visitante", async () => {
      const app = await criarApp({ db: amb.db, chaveDoParceiro: "x" });
      app.get("/so-participante", { preHandler: exigirParticipante }, async () => "ok");
      const participante = await logado(app, SEED.participante);
      expect((await participante.get("/so-participante")).body).toBe("ok");
      const organizador = await logado(app, SEED.organizadorA);
      expect((await organizador.get("/so-participante")).statusCode).toBe(403);
      const visitante = await new Navegador(app).get("/so-participante");
      expect(visitante.statusCode).toBe(303);
      expect(visitante.headers.location).toBe("/entrar?voltar=%2Fso-participante");
      await app.close();
    });
  });
});
