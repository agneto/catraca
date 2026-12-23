// F02-AC01 e F02-AC02 (R01): criar evento como rascunho, com validação.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEventoPelaInterface, dadosDeEvento, dataPassada } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";

describe("F02 criação de evento", () => {
  let amb: Ambiente;
  let a: Navegador;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true });
    a = await logado(amb.app, SEED.organizadorA);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("cria com os dados de R01 e nasce como rascunho", async () => {
    const id = await criarEventoPelaInterface(a, { nome: "Jazz no Porão", lotacao: "2", preco: "100,00" });
    const { rows } = await amb.db.query(
      "SELECT name, venue, capacity, price_cents, status, organizer_id FROM events WHERE id = $1",
      [id],
    );
    expect(rows[0]).toMatchObject({ name: "Jazz no Porão", venue: "Bar do Porão", capacity: 2, price_cents: 10000, status: "draft" });
    const pagina = await a.get(`/organizador/eventos/${id}?aviso=criado`);
    expect(pagina.statusCode).toBe(200);
    expect(pagina.body).toContain("Rascunho");
    expect(pagina.body).toContain("Evento criado como rascunho.");
    expect(pagina.body).toContain("Publicar evento");
  });

  it.each([
    [{ inicio: dataPassada(1) }, "A data de início precisa estar no futuro"],
    [{ inicio: "" }, "Informe a data e a hora de início"],
    [{ lotacao: "0" }, "A lotação deve ser um número inteiro de pelo menos 1"],
    [{ lotacao: "2.5" }, "A lotação deve ser um número inteiro de pelo menos 1"],
    [{ preco: "0" }, "O preço deve ser maior que zero"],
    [{ preco: "abc" }, "Informe o preço em reais, por exemplo 100,00"],
    [{ nome: "" }, "Informe o nome do evento"],
    [{ local: "" }, "Informe o local"],
  ])("rejeita %o com %s, sem gravar nada", async (extra, mensagem) => {
    const antes = await amb.db.query("SELECT count(*)::int AS n FROM events");
    const res = await a.post("/organizador/eventos", { ...dadosDeEvento(extra) });
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain(mensagem);
    const depois = await amb.db.query("SELECT count(*)::int AS n FROM events");
    expect(depois.rows[0].n).toBe(antes.rows[0].n);
  });

  it("devolve o formulário com o que foi digitado", async () => {
    const res = await a.post("/organizador/eventos", { ...dadosDeEvento({ nome: "Show <especial>", preco: "0" }) });
    expect(res.body).toContain('value="Show &lt;especial&gt;"');
  });
});
