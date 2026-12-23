// F03-AC02, AC03, AC07, AC08 e CF02 (F01 → F03): compra pela vitrine e "Meus ingressos".
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar, criarEventoPelaInterface } from "../helpers/eventos.js";
import { Navegador, SEED, logado } from "../helpers/navegador.js";
import { CARTAO, comprarPelaVitrine, esperarStatus, statusDoIngresso, vagasOcupadas } from "../helpers/vendas.js";

describe("F03 compra pela vitrine", () => {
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

  it("nasce pendente, aparece em Meus ingressos e confirma com o final 0001 (R06, R08, R09)", async () => {
    const evento = await criarEPublicar(a, { nome: "Show Confirma" });
    const res = await p.post(`/eventos/${evento}/comprar`, { cartao: CARTAO.aprovaRapido });
    expect(res.statusCode).toBe(303);
    const ingresso = /compra=(tkt_[a-z2-7]+)/.exec(String(res.headers.location))![1]!;
    expect(await statusDoIngresso(amb.db, ingresso)).toBe("pending");

    const lista = await p.get(String(res.headers.location));
    expect(lista.body).toContain("Show Confirma");
    expect(lista.body).toContain("pendente");
    const { rows } = await amb.db.query<{ code: string }>("SELECT code FROM tickets WHERE id = $1", [ingresso]);
    expect(rows[0]!.code).toMatch(/^[A-Z2-9]{8}$/);
    expect(lista.body).toContain(rows[0]!.code);

    await esperarStatus(amb.db, ingresso, "confirmed");
    expect((await p.get("/meus-ingressos")).body).toContain("confirmado");
  });

  it("pendente ocupa vaga até a resposta, e a recusa libera a vaga (R05, R08)", async () => {
    const evento = await criarEPublicar(a, { nome: "Show Lotado", lotacao: "1" });
    const ingresso = await comprarPelaVitrine(p, evento, CARTAO.recusaLento);
    expect(await vagasOcupadas(amb.db, evento)).toBe(1);
    expect((await p.get("/")).body).toMatch(/Show Lotado[\s\S]*Ingressos esgotados/);
    await esperarStatus(amb.db, ingresso, "declined");
    expect(await vagasOcupadas(amb.db, evento)).toBe(0);
    expect((await p.get("/meus-ingressos")).body).toContain("recusado");
    expect((await p.get("/")).body).toMatch(/Show Lotado[\s\S]*Vagas disponíveis: 1/);
  });

  it.each([CARTAO.recusaRapido, CARTAO.outroFinal])("o final de %s é recusado", async (cartao) => {
    const evento = await criarEPublicar(a);
    const ingresso = await comprarPelaVitrine(p, evento, cartao);
    await esperarStatus(amb.db, ingresso, "declined");
  });

  it.each(["123", "40000000000000011", "4000-0000-0000-0001", ""])(
    "cartão %s é rejeitado antes de criar o ingresso",
    async (cartao) => {
      const evento = await criarEPublicar(a);
      const res = await p.post(`/eventos/${evento}/comprar`, { cartao });
      expect(res.statusCode).toBe(422);
      expect(res.body).toContain("Número do cartão deve ter 16 dígitos");
      expect(await vagasOcupadas(amb.db, evento)).toBe(0);
    },
  );

  it("evento em rascunho não aceita compra", async () => {
    const rascunho = await criarEventoPelaInterface(a);
    const res = await p.post(`/eventos/${rascunho}/comprar`, { cartao: CARTAO.aprovaRapido });
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain("Evento indisponível");
  });

  it("CF02: conta criada no cadastro compra, e Meus ingressos mostra só os dela", async () => {
    const evento = await criarEPublicar(a, { nome: "Show da Nova Conta" });
    const nova = new Navegador(amb.app);
    expect((await nova.post("/cadastro", { nome: "Nova", email: "nova.cf02@example.com", senha: "senha-cf02" })).statusCode).toBe(303);
    await comprarPelaVitrine(nova, evento);
    const daNova = (await nova.get("/meus-ingressos")).body;
    expect(daNova).toContain("Show da Nova Conta");
    expect(daNova).not.toContain("Show Confirma");
    expect((await p.get("/meus-ingressos")).body).not.toContain("Show da Nova Conta");
  });

  it("CF02: sem login a vitrine não oferece compra; organizador não compra", async () => {
    const evento = await criarEPublicar(a, { nome: "Show Visitante" });
    const visitante = new Navegador(amb.app);
    const vitrine = (await visitante.get("/")).body;
    expect(vitrine).toContain("Show Visitante");
    expect(vitrine).not.toContain(`/eventos/${evento}/comprar`);
    const tentativa = await visitante.post(`/eventos/${evento}/comprar`, { cartao: CARTAO.aprovaRapido });
    expect(tentativa.statusCode).toBe(303);
    expect(tentativa.headers.location).toContain("/entrar");
    expect((await a.post(`/eventos/${evento}/comprar`, { cartao: CARTAO.aprovaRapido })).statusCode).toBe(403);
    expect((await visitante.get("/meus-ingressos")).statusCode).toBe(303);
  });

  it("códigos são únicos, com 8 caracteres (R09)", async () => {
    const evento = await criarEPublicar(a, { lotacao: "40" });
    for (let i = 0; i < 20; i++) await comprarPelaVitrine(p, evento, CARTAO.recusaRapido);
    const { rows } = await amb.db.query<{ total: number; distintos: number }>(
      "SELECT count(*)::int AS total, count(DISTINCT code)::int AS distintos FROM tickets",
    );
    expect(rows[0]!.distintos).toBe(rows[0]!.total);
  });
});
