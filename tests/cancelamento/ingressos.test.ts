// F06-AC02, AC03 e CF11 (F03 → F06): o efeito nos ingressos e as respostas tardias.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comprarIngresso } from "../../src/vendas/compra.js";
import { criarAmbiente, type Ambiente } from "../helpers/ambiente.js";
import { cancelarPelaInterface } from "../helpers/cancelamento.js";
import { criarEPublicar } from "../helpers/eventos.js";
import { SEED, logado, type Navegador } from "../helpers/navegador.js";
import { CARTAO, comprarPelaVitrine, esperar, esperarStatus, statusDoIngresso, vagasOcupadas } from "../helpers/vendas.js";

/** Faz as respostas combinadas com o gateway vencerem agora (simula o tempo passando). */
async function vencerRespostas(amb: Ambiente, ingressos: string[]): Promise<void> {
  await amb.db.query("UPDATE gateway_requests SET respond_at = now() - interval '1 second' WHERE ticket_id = ANY($1)", [ingressos]);
}

describe("F06 cancelamento: ingressos com o gateway ligado", () => {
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

  it("CF11: confirmado → estornado e pendente lento → cancelado, na hora; a resposta tardia não muda nada (R11, R08)", async () => {
    const evento = await criarEPublicar(a, { lotacao: "5" });
    const confirmado = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    await esperarStatus(amb.db, confirmado, "confirmed");
    const pendente = await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);
    expect(await statusDoIngresso(amb.db, pendente)).toBe("pending");

    const antes = Date.now();
    await cancelarPelaInterface(a, evento);
    expect(await statusDoIngresso(amb.db, confirmado)).toBe("refunded");
    expect(await statusDoIngresso(amb.db, pendente)).toBe("cancelled");
    expect(Date.now() - antes).toBeLessThan(10_000);
    expect(await vagasOcupadas(amb.db, evento)).toBe(0);

    // A resposta lenta (aprovação) chega depois e é entregue, mas não muda o ingresso.
    await esperar(async () => {
      const { rows } = await amb.db.query("SELECT delivered_at FROM gateway_requests WHERE ticket_id = $1", [pendente]);
      return rows[0]?.delivered_at !== null;
    }, 10_000);
    expect(await statusDoIngresso(amb.db, pendente)).toBe("cancelled");
    const meus = (await p.get("/meus-ingressos")).body;
    expect(meus).toContain("estornado");
    expect(meus).toContain("cancelado");
  });
});

describe("F06 cancelamento: respostas tardias com o gateway controlado", () => {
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

  it("aprovação e recusa que chegam depois do cancelamento não mudam nenhum ingresso (F06-AC03)", async () => {
    const evento = await criarEPublicar(a, { lotacao: "5" });
    const aprova = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    const recusa = await comprarPelaVitrine(p, evento, CARTAO.recusaRapido);
    await cancelarPelaInterface(a, evento);

    await vencerRespostas(amb, [aprova, recusa]);
    expect(await amb.gateway.entregarRespostasVencidas()).toBe(2);
    expect(await statusDoIngresso(amb.db, aprova)).toBe("cancelled");
    expect(await statusDoIngresso(amb.db, recusa)).toBe("cancelled");
  });

  it("recusado e cancelado de antes ficam como estão; só confirmados e pendentes mudam (F06-AC02)", async () => {
    const evento = await criarEPublicar(a, { lotacao: "5" });
    const recusado = await comprarPelaVitrine(p, evento, CARTAO.recusaRapido);
    const confirmado = await comprarPelaVitrine(p, evento, CARTAO.aprovaRapido);
    await vencerRespostas(amb, [recusado, confirmado]);
    await amb.gateway.entregarRespostasVencidas();
    const pendente = await comprarPelaVitrine(p, evento, CARTAO.aprovaLento);

    await cancelarPelaInterface(a, evento);
    expect(await statusDoIngresso(amb.db, recusado)).toBe("declined");
    expect(await statusDoIngresso(amb.db, confirmado)).toBe("refunded");
    expect(await statusDoIngresso(amb.db, pendente)).toBe("cancelled");
  });

  it("compras simultâneas ao cancelamento: nenhuma fica viva depois dele (R11, R07)", async () => {
    for (let rodada = 1; rodada <= 5; rodada++) {
      const evento = await criarEPublicar(a, { nome: `Corrida ${rodada}`, lotacao: "10" });
      const compras = Array.from({ length: 20 }, (_, i) =>
        comprarIngresso(amb.db, amb.gateway, {
          eventoId: evento,
          canal: "partner",
          compradorId: null,
          compradorEmail: `corrida${i}@example.com`,
          cartao: CARTAO.aprovaRapido,
        }),
      );
      const cancelamento = a.post(`/organizador/eventos/${evento}/cancelar`);
      const [resultado] = await Promise.all([cancelamento, Promise.all(compras)]);
      expect(resultado.statusCode).toBe(303);
      expect(await vagasOcupadas(amb.db, evento)).toBe(0);
      // Depois do cancelamento, mais nenhuma compra entra.
      const depois = await comprarIngresso(amb.db, amb.gateway, {
        eventoId: evento,
        canal: "partner",
        compradorId: null,
        compradorEmail: "tarde@example.com",
        cartao: CARTAO.aprovaRapido,
      });
      expect(depois).toEqual({ ok: false, motivo: "evento_indisponivel" });
    }
  });
});
