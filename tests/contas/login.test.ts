// F01-AC02: login, destino por papel e logout.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { Navegador, SEED, logado } from "../helpers/navegador.js";

describe("F01 login e logout", () => {
  let amb: Ambiente;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it.each([
    [SEED.organizadorA, "/organizador"],
    [SEED.organizadorB, "/organizador"],
    [SEED.participante, "/"],
  ])("conta da seed %o entra e vai para %s", async (conta, destino) => {
    const nav = new Navegador(amb.app);
    const res = await nav.post("/entrar", { email: conta.email, senha: conta.senha });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe(destino);
    const pagina = await nav.get(destino);
    expect(pagina.statusCode).toBe(200);
    expect(pagina.body).toContain(conta.nome);
  });

  it("e-mail sem diferenciar maiúsculas", async () => {
    const res = await new Navegador(amb.app).post("/entrar", {
      email: "PARTICIPANTE@CATRACA.DEV",
      senha: SEED.participante.senha,
    });
    expect(res.statusCode).toBe(303);
  });

  it("volta para o caminho pedido, só se for local", async () => {
    const nav = new Navegador(amb.app);
    const res = await nav.post("/entrar", { ...SEED.organizadorA, voltar: "/organizador?x=1" });
    expect(res.headers.location).toBe("/organizador?x=1");
    const externo = await new Navegador(amb.app).post("/entrar", { ...SEED.organizadorA, voltar: "//evil.example" });
    expect(externo.headers.location).toBe("/organizador");
  });

  it.each([
    [{ email: SEED.participante.email, senha: "senha-errada" }],
    [{ email: "ninguem@example.com", senha: "qualquer-coisa" }],
  ])("credenciais inválidas não dizem qual campo errou: %o", async (formulario) => {
    const nav = new Navegador(amb.app);
    const res = await nav.post("/entrar", formulario);
    expect(res.statusCode).toBe(401);
    expect(res.body).toContain("E-mail ou senha inválidos");
    expect(nav.cookie("catraca_sessao")).toBeUndefined();
  });

  it("logout apaga a sessão no banco, não só o cookie", async () => {
    const nav = await logado(amb.app, SEED.participante);
    const token = nav.cookie("catraca_sessao")!;
    const res = await nav.post("/sair");
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe("/");
    expect(nav.cookie("catraca_sessao")).toBeUndefined();

    const antigo = new Navegador(amb.app);
    antigo.definirCookie("catraca_sessao", token);
    const inicio = await antigo.get("/");
    expect(inicio.body).toContain("Entrar");
    expect(inicio.body).not.toContain(SEED.participante.nome);
  });

  it("cookie com token desconhecido é tratado como visitante", async () => {
    const nav = new Navegador(amb.app);
    nav.definirCookie("catraca_sessao", "token-inventado");
    const res = await nav.get("/organizador");
    expect(res.statusCode).toBe(303);
  });
});
