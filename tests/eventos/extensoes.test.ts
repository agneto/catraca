// P02.2 e P02.4: seções da página de gestão e validadores de lotação.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ExtensoesDeEventos } from "../../src/eventos/extensoes.js";
import { html } from "../../src/shared/html.js";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEventoPelaInterface, dadosDeEvento } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";

describe("F02 pontos de extensão", () => {
  let amb: Ambiente;
  let a: Navegador;
  const extensoes = new ExtensoesDeEventos();
  const chamadas: Array<{ lotacaoAtual: number; nova: number }> = [];

  beforeAll(async () => {
    extensoes.adicionarValidadorDeLotacao(async (tx, evento, nova) => {
      chamadas.push({ lotacaoAtual: evento.lotacao, nova });
      const { rows } = await tx.query("SELECT 1 AS dentro_da_transacao");
      expect(rows).toHaveLength(1);
      return nova < 2 ? "Lotação menor que as vagas ocupadas (teste)" : null;
    });
    extensoes.adicionarSecao({ id: "segunda", ordem: 30, renderizar: async () => html`<section>SEGUNDA</section>` });
    extensoes.adicionarSecao({
      id: "primeira",
      ordem: 20,
      renderizar: async ({ evento, resultado }) => html`<section>PRIMEIRA ${evento.nome} ${resultado ?? ""}</section>`,
    });
    amb = await criarAmbiente({ seed: true, extensoesDeEventos: extensoes });
    a = await logado(amb.app, SEED.organizadorA);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("seções aparecem depois dos dados, na ordem", async () => {
    const id = await criarEventoPelaInterface(a, { nome: "Com seções" });
    const body = (await a.get(`/organizador/eventos/${id}`)).body;
    const posDados = body.indexOf("Dados do evento");
    const posPrimeira = body.indexOf("PRIMEIRA Com seções");
    const posSegunda = body.indexOf("SEGUNDA");
    expect(posDados).toBeGreaterThan(-1);
    expect(posPrimeira).toBeGreaterThan(posDados);
    expect(posSegunda).toBeGreaterThan(posPrimeira);
  });

  it("seção com id repetido é recusada", () => {
    expect(() => extensoes.adicionarSecao({ id: "primeira", ordem: 1, renderizar: async () => html`` })).toThrow();
  });

  it("validador de lotação só roda quando a lotação muda e pode recusar", async () => {
    const id = await criarEventoPelaInterface(a, { lotacao: "3" });
    chamadas.length = 0;
    expect((await a.post(`/organizador/eventos/${id}`, { ...dadosDeEvento({ lotacao: "3", nome: "Mesmo" }) })).statusCode).toBe(303);
    expect(chamadas).toHaveLength(0);

    const recusa = await a.post(`/organizador/eventos/${id}`, { ...dadosDeEvento({ lotacao: "1", nome: "Não grava" }) });
    expect(recusa.statusCode).toBe(422);
    expect(recusa.body).toContain("Lotação menor que as vagas ocupadas (teste)");
    expect(chamadas).toEqual([{ lotacaoAtual: 3, nova: 1 }]);
    const { rows } = await amb.db.query("SELECT name, capacity FROM events WHERE id = $1", [id]);
    expect(rows[0]).toEqual({ name: "Mesmo", capacity: 3 });

    expect((await a.post(`/organizador/eventos/${id}`, { ...dadosDeEvento({ lotacao: "5" }) })).statusCode).toBe(303);
  });
});
