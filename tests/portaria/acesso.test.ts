// F05-AC05 (R13, R04), CF07 (F01 → F05) e CF08 (F02 → F05): painel e check-in aparecem na
// página de gestão do evento (F02), em /organizador/eventos/{id}, depois dos dados, e só
// para o dono. Outro organizador recebe o 404 de F02; participante, o 403 de F01; visitante
// vai ao login (F01). Em nenhum caso aparece dado do evento nem o ingresso é marcado.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { Navegador, SEED, logado } from "../helpers/navegador.js";
import {
  R10,
  checkIn,
  codigoDoIngresso,
  estadoDoCheckIn,
  lerPainel,
  mensagemDoCheckInDoDono,
  painelEsperado,
  responderGateway,
} from "../helpers/portaria.js";
import { comprarPelaVitrine } from "../helpers/vendas.js";

describe("F05 acesso ao painel e ao check-in (R13)", () => {
  let amb: Ambiente;
  let a: Navegador;
  let b: Navegador;
  let participante: Navegador;
  let e1: string;
  let c1: { id: string; codigo: string };
  const NOME = "Segredo da Portaria";

  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
    a = await logado(amb.app, SEED.organizadorA);
    b = await logado(amb.app, SEED.organizadorB);
    participante = await logado(amb.app, SEED.participante);
    e1 = await criarEPublicar(a, { nome: NOME, lotacao: "3", preco: "123,45" });
    const id = await comprarPelaVitrine(participante, e1);
    await responderGateway(amb.db, id, true);
    c1 = { id, codigo: await codigoDoIngresso(amb.db, id) };
  });
  afterAll(async () => {
    await amb.fechar();
  });

  /** Nada do evento, do painel nem do check-in de E1 na resposta. */
  function semDadosDeE1(corpo: string): void {
    for (const proibido of [NOME, c1.codigo, "data-painel", "data-resultado-check-in", "R$ 123,45", "/check-in", ...Object.values(R10)]) {
      expect(corpo, proibido).not.toContain(proibido);
    }
  }

  it("CF08: na página de gestão do dono, painel e check-in aparecem depois dos dados do evento", async () => {
    const res = await a.get(`/organizador/eventos/${e1}`);
    expect(res.statusCode).toBe(200);
    const corpo = res.body;
    const posDados = corpo.indexOf('id="dados"');
    const posPainel = corpo.indexOf('id="painel"');
    const posCheckIn = corpo.indexOf('id="check-in"');
    expect(posDados).toBeGreaterThan(-1);
    expect(posPainel).toBeGreaterThan(posDados);
    expect(posCheckIn).toBeGreaterThan(posPainel);
    expect(corpo).toContain(`action="/organizador/eventos/${e1}/check-in"`);
    expect(corpo).toContain('name="codigo"');
    expect(corpo).toContain("Fazer check-in");
    expect(lerPainel(corpo)).toEqual(
      painelEsperado({ confirmados: 1, pendentes: 0, checkIns: 0, vagas: 2, receita: "R$ 123,45", estornados: 0 }),
    );
  });

  it("CF07: o organizador B recebe 404 sem dados na página e no check-in, e o ingresso não é marcado", async () => {
    const pagina = await b.get(`/organizador/eventos/${e1}`);
    expect(pagina.statusCode).toBe(404);
    expect(pagina.body).toContain("Evento não encontrado");
    semDadosDeE1(pagina.body);

    const tentativa = await checkIn(b, e1, c1.codigo);
    expect(tentativa.status).toBe(404);
    expect(tentativa.corpo).toContain("Evento não encontrado");
    semDadosDeE1(tentativa.corpo);
    expect(await estadoDoCheckIn(amb.db, c1.id)).toEqual({ checkedIn: false, marcadoEm: false });
  });

  it("evento inexistente responde 404 no check-in", async () => {
    const res = await checkIn(a, "evt_naoexiste", c1.codigo);
    expect(res.status).toBe(404);
    expect(res.corpo).toContain("Evento não encontrado");
  });

  it("CF07: participante recebe 403 e visitante vai ao login, sem dados e sem marcar", async () => {
    for (const nav of [participante, new Navegador(amb.app)]) {
      const pagina = await nav.get(`/organizador/eventos/${e1}`);
      const tentativa = await nav.post(`/organizador/eventos/${e1}/check-in`, { codigo: c1.codigo });
      for (const res of [pagina, tentativa]) {
        if (nav === participante) {
          expect(res.statusCode).toBe(403);
          expect(res.body).toContain("Acesso restrito");
        } else {
          expect(res.statusCode).toBe(303);
          expect(String(res.headers.location)).toMatch(/^\/entrar/);
        }
        semDadosDeE1(res.body);
      }
    }
    expect(await estadoDoCheckIn(amb.db, c1.id)).toEqual({ checkedIn: false, marcadoEm: false });
  });

  it("o painel de B mostra só os números do evento de B", async () => {
    const deB = await criarEPublicar(b, { nome: "Evento do Bruno", lotacao: "4" });
    const corpo = (await b.get(`/organizador/eventos/${deB}`)).body;
    expect(lerPainel(corpo)).toEqual(
      painelEsperado({ confirmados: 0, pendentes: 0, checkIns: 0, vagas: 4, receita: "R$ 0,00", estornados: 0 }),
    );
    expect(corpo).not.toContain(NOME);
  });

  it("depois de tudo isso, o dono ainda faz o check-in: nada tinha sido marcado", async () => {
    expect(await mensagemDoCheckInDoDono(a, e1, c1.codigo)).toBe(R10.liberada);
  });
});
