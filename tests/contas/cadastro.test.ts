// F01-AC01: cadastro de participante.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { Navegador } from "../helpers/navegador.js";

describe("F01 cadastro de participante", () => {
  let amb: Ambiente;
  beforeAll(async () => {
    amb = await criarAmbiente();
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("cria a conta como participante e já entra logado", async () => {
    const nav = new Navegador(amb.app);
    const res = await nav.post("/cadastro", { nome: "Carla Teste", email: "carla@example.com", senha: "senha-segura" });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe("/");
    expect(nav.cookie("catraca_sessao")).toBeTruthy();

    const inicio = await nav.get("/");
    expect(inicio.body).toContain("Carla Teste");
    expect(inicio.body).toContain("Sair");
    expect(inicio.body).toContain("Meus ingressos");

    const { rows } = await amb.db.query("SELECT role FROM users WHERE email = 'carla@example.com'");
    expect(rows).toEqual([{ role: "participant" }]);
  });

  it("recusa e-mail já cadastrado, sem diferenciar maiúsculas", async () => {
    const res = await new Navegador(amb.app).post("/cadastro", {
      nome: "Outra",
      email: "CARLA@EXAMPLE.COM",
      senha: "outra-senha",
    });
    expect(res.statusCode).toBe(409);
    expect(res.body).toContain("Já existe uma conta com este e-mail");
    const { rows } = await amb.db.query("SELECT count(*)::int AS n FROM users WHERE lower(email) = 'carla@example.com'");
    expect(rows[0].n).toBe(1);
  });

  it.each([
    [{ nome: "", email: "x@example.com", senha: "12345678" }, "Informe o nome"],
    [{ nome: "Xis", email: "nao-e-email", senha: "12345678" }, "Informe um e-mail válido"],
    [{ nome: "Xis", email: "x@example.com", senha: "curta" }, "A senha deve ter pelo menos 8 caracteres"],
  ])("valida os campos: %o → %s", async (formulario, mensagem) => {
    const nav = new Navegador(amb.app);
    const res = await nav.post("/cadastro", formulario);
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain(mensagem);
    expect(nav.cookie("catraca_sessao")).toBeUndefined();
    if (formulario.nome) expect(res.body).toContain(`value="${formulario.nome}"`);
    expect(res.body).toContain(`value="${formulario.email}"`);
    expect(res.body).not.toContain(formulario.senha === "curta" ? 'value="curta"' : "value=\"12345678\"");
  });
});
