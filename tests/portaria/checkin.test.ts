// F05-AC01 e F05-AC02 (R10): a mensagem de cada situação, a ordem entre elas, só
// "Entrada liberada" marca, código de outro evento é inválido, e dois check-ins
// simultâneos do mesmo código dão uma só "Entrada liberada".
// O laço do gateway fica desligado: o status de cada ingresso é decidido pelo teste (P03.4).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fazerCheckIn, normalizarCodigoDigitado } from "../../src/portaria/checkin.js";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import {
  R10,
  cancelarEventoNoBanco,
  codigoDoIngresso,
  comprarPeloParceiro,
  estadoDoCheckIn,
  mensagemDoCheckInDoDono,
  mudarStatusNoBanco,
  responderGateway,
  secaoDeCheckIn,
  checkIn,
} from "../helpers/portaria.js";
import { CARTAO, comprarPelaVitrine } from "../helpers/vendas.js";

describe("F05 check-in (R10)", () => {
  let amb: Ambiente;
  let a: Navegador;
  let p: Navegador;
  beforeAll(async () => {
    amb = await criarAmbiente({ seed: true, iniciarGateway: false });
    a = await logado(amb.app, SEED.organizadorA);
    p = await logado(amb.app, SEED.participante);
  });
  afterAll(async () => {
    await amb.fechar();
  });

  /** Ingresso comprado na vitrine e já confirmado; devolve id e código. */
  async function confirmado(evento: string): Promise<{ id: string; codigo: string }> {
    const id = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    await responderGateway(amb.db, id, true);
    return { id, codigo: await codigoDoIngresso(amb.db, id) };
  }

  async function pendente(evento: string): Promise<{ id: string; codigo: string }> {
    const id = await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);
    return { id, codigo: await codigoDoIngresso(amb.db, id) };
  }

  it("confirmado: Entrada liberada e marca; de novo: Ingresso já utilizado", async () => {
    const evento = await criarEPublicar(a, { nome: "Check-in Liberado", lotacao: "5" });
    const c1 = await confirmado(evento);

    const primeira = await checkIn(a, evento, c1.codigo);
    expect(primeira.status).toBe(200);
    expect(primeira.mensagem).toBe(R10.liberada);
    expect(await estadoDoCheckIn(amb.db, c1.id)).toEqual({ checkedIn: true, marcadoEm: true });

    expect(await mensagemDoCheckInDoDono(a, evento, c1.codigo)).toBe(R10.utilizado);
    expect(await estadoDoCheckIn(amb.db, c1.id)).toEqual({ checkedIn: true, marcadoEm: true });
  });

  it("a mensagem aparece logo abaixo do campo, sozinha, na página de gestão", async () => {
    const evento = await criarEPublicar(a, { nome: "Mensagem Abaixo", lotacao: "5" });
    const c1 = await confirmado(evento);
    const { corpo } = await checkIn(a, evento, c1.codigo);
    expect(corpo).toContain("Mensagem Abaixo");
    const secao = secaoDeCheckIn(corpo);
    const posCampo = secao.indexOf('name="codigo"');
    const posMensagem = secao.indexOf("data-resultado-check-in");
    expect(posCampo).toBeGreaterThan(-1);
    expect(posMensagem).toBeGreaterThan(posCampo);
    const exibidas = Object.values(R10).filter((m) => secao.includes(m));
    expect(exibidas).toEqual([R10.liberada]);
    // Sem check-in feito, a seção não mostra mensagem nenhuma.
    expect((await a.get(`/organizador/eventos/${evento}`)).body).not.toContain("data-resultado-check-in");
  });

  it("pendente, recusado, cancelado e estornado: Ingresso não confirmado, sem marcar", async () => {
    const evento = await criarEPublicar(a, { nome: "Não Confirmados", lotacao: "5" });
    const pend = await pendente(evento);
    const recusado = await comprarPelaVitrine(p, evento, CARTAO.recusaRapido);
    await responderGateway(amb.db, recusado, false);
    const cancelado = await comprarPeloParceiro(amb.db, amb.gateway, evento);
    await mudarStatusNoBanco(amb.db, cancelado, "cancelled");
    const estornado = await confirmado(evento);
    await mudarStatusNoBanco(amb.db, estornado.id, "refunded");

    for (const id of [pend.id, recusado, cancelado, estornado.id]) {
      expect(await mensagemDoCheckInDoDono(a, evento, await codigoDoIngresso(amb.db, id))).toBe(R10.naoConfirmado);
      expect(await estadoDoCheckIn(amb.db, id)).toEqual({ checkedIn: false, marcadoEm: false });
    }
  });

  it.each(["ZZZZZZZZ", "", "   ", "ABC"])("código %j inexistente: Ingresso inválido para este evento", async (codigo) => {
    const evento = await criarEPublicar(a, { nome: "Código Inexistente" });
    expect(await mensagemDoCheckInDoDono(a, evento, codigo)).toBe(R10.invalido);
  });

  it("código de outro evento é inválido, não é marcado e depois entra no próprio evento", async () => {
    const e1 = await criarEPublicar(a, { nome: "Evento Um", lotacao: "5" });
    const e2 = await criarEPublicar(a, { nome: "Evento Dois", lotacao: "5" });
    const c4 = await confirmado(e2);

    const { corpo, mensagem } = await checkIn(a, e1, c4.codigo);
    expect(mensagem).toBe(R10.invalido);
    expect(corpo).not.toContain("Evento Dois");
    expect(await estadoDoCheckIn(amb.db, c4.id)).toEqual({ checkedIn: false, marcadoEm: false });

    expect(await mensagemDoCheckInDoDono(a, e2, c4.codigo)).toBe(R10.liberada);
  });

  it("código de evento de outro organizador também é só inválido", async () => {
    const b = await logado(amb.app, SEED.organizadorB);
    const deB = await criarEPublicar(b, { nome: "Festa do Bruno", lotacao: "5" });
    const ingressoDeB = await confirmado(deB);
    const deA = await criarEPublicar(a, { nome: "Festa da Ana" });

    const { corpo, mensagem } = await checkIn(a, deA, ingressoDeB.codigo);
    expect(mensagem).toBe(R10.invalido);
    expect(corpo).not.toContain("Festa do Bruno");
    expect(await estadoDoCheckIn(amb.db, ingressoDeB.id)).toEqual({ checkedIn: false, marcadoEm: false });
  });

  it("minúsculas e espaços nas pontas: o código é reconhecido", async () => {
    const evento = await criarEPublicar(a, { nome: "Digitação Livre", lotacao: "5" });
    const c1 = await confirmado(evento);
    expect(await mensagemDoCheckInDoDono(a, evento, `  ${c1.codigo.toLowerCase()} `)).toBe(R10.liberada);
    expect(await estadoDoCheckIn(amb.db, c1.id)).toEqual({ checkedIn: true, marcadoEm: true });
    expect(await mensagemDoCheckInDoDono(a, evento, `\t${c1.codigo.toLowerCase()}`)).toBe(R10.utilizado);
    expect(normalizarCodigoDigitado("  nzxlxu68 ")).toBe("NZXLXU68");
  });

  describe("ordem de R10 (a primeira situação verdadeira vence)", () => {
    it("evento cancelado vem depois de inválido e antes de não confirmado e já utilizado", async () => {
      const e3 = await criarEPublicar(a, { nome: "Evento Cancelado", lotacao: "5" });
      const outro = await criarEPublicar(a, { nome: "Evento Vizinho", lotacao: "5" });
      const c3 = await confirmado(e3);
      const usado = await confirmado(e3);
      expect(await mensagemDoCheckInDoDono(a, e3, usado.codigo)).toBe(R10.liberada);
      const pend = await pendente(e3);
      const deOutro = await confirmado(outro);
      await cancelarEventoNoBanco(amb.db, e3);

      expect(await mensagemDoCheckInDoDono(a, e3, c3.codigo)).toBe(R10.cancelado);
      expect(await mensagemDoCheckInDoDono(a, e3, pend.codigo)).toBe(R10.cancelado);
      expect(await mensagemDoCheckInDoDono(a, e3, usado.codigo)).toBe(R10.cancelado);
      expect(await mensagemDoCheckInDoDono(a, e3, "ZZZZZZZZ")).toBe(R10.invalido);
      expect(await mensagemDoCheckInDoDono(a, e3, deOutro.codigo)).toBe(R10.invalido);
      expect(await estadoDoCheckIn(amb.db, c3.id)).toEqual({ checkedIn: false, marcadoEm: false });
    });

    it("não confirmado vem antes de já utilizado", async () => {
      const evento = await criarEPublicar(a, { nome: "Usado e Estornado", lotacao: "5" });
      const c1 = await confirmado(evento);
      expect(await mensagemDoCheckInDoDono(a, evento, c1.codigo)).toBe(R10.liberada);
      await mudarStatusNoBanco(amb.db, c1.id, "refunded");
      expect(await mensagemDoCheckInDoDono(a, evento, c1.codigo)).toBe(R10.naoConfirmado);
    });
  });

  describe("check-ins simultâneos do mesmo código", () => {
    it("10 rodadas de 10 check-ins pelo serviço: um Entrada liberada, o resto já utilizado", async () => {
      for (let rodada = 1; rodada <= 10; rodada++) {
        const evento = await criarEPublicar(a, { nome: `Porta ${rodada}`, lotacao: "5" });
        const c = await confirmado(evento);
        const resultados = await Promise.all(Array.from({ length: 10 }, () => fazerCheckIn(amb.db, evento, c.codigo)));
        const mensagens = resultados.map((r) => r.mensagem);
        expect({ rodada, liberadas: mensagens.filter((m) => m === R10.liberada).length }).toEqual({ rodada, liberadas: 1 });
        expect(mensagens.filter((m) => m === R10.utilizado)).toHaveLength(9);
        expect(await estadoDoCheckIn(amb.db, c.id)).toEqual({ checkedIn: true, marcadoEm: true });
      }
    });

    it("pela rota, 8 check-ins ao mesmo tempo: uma Entrada liberada", async () => {
      const evento = await criarEPublicar(a, { nome: "Porta pela Rota", lotacao: "5" });
      const c = await confirmado(evento);
      const respostas = await Promise.all(Array.from({ length: 8 }, () => checkIn(a, evento, c.codigo)));
      expect(respostas.map((r) => r.status)).toEqual(Array(8).fill(200));
      const mensagens = respostas.map((r) => r.mensagem);
      expect(mensagens.filter((m) => m === R10.liberada)).toHaveLength(1);
      expect(mensagens.filter((m) => m === R10.utilizado)).toHaveLength(7);
    });
  });
});
