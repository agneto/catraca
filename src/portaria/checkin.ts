// Check-in por código (P05.1, R10).
//
// A primeira situação verdadeira define a mensagem, nesta ordem: código inexistente ou de
// outro evento → evento cancelado → não confirmado → já utilizado → entrada liberada.
// Um código de outro evento nunca revela nada desse outro evento: é só "inválido".
//
// Concorrência: a transação trava o evento (P02.4), o que serializa o check-in com o
// cancelamento (F06) e com outro check-in do mesmo evento; a marcação ainda é um UPDATE
// atômico (só confirmado e sem check-in). Dois check-ins do mesmo código ao mesmo tempo
// dão um só "Entrada liberada"; o outro recebe "Ingresso já utilizado".
import { travarEvento } from "../eventos/repositorio.js";
import { emTransacao, type Db } from "../shared/db.js";
import { buscarIngressoPorCodigo } from "../vendas/repositorio.js";
import { marcarCheckIn } from "./repositorio.js";

/** Mensagens de R10, exatamente como no brief. */
export const MENSAGENS_DO_CHECK_IN = {
  invalido: "Ingresso inválido para este evento",
  eventoCancelado: "Evento cancelado",
  naoConfirmado: "Ingresso não confirmado",
  jaUtilizado: "Ingresso já utilizado",
  liberada: "Entrada liberada",
} as const;

export type SituacaoDoCheckIn = keyof typeof MENSAGENS_DO_CHECK_IN;

export interface ResultadoDoCheckIn {
  situacao: SituacaoDoCheckIn;
  mensagem: (typeof MENSAGENS_DO_CHECK_IN)[SituacaoDoCheckIn];
}

const resultado = (situacao: SituacaoDoCheckIn): ResultadoDoCheckIn => ({ situacao, mensagem: MENSAGENS_DO_CHECK_IN[situacao] });

/** O que o organizador digita na porta: maiúsculas, sem espaços nas pontas. */
export function normalizarCodigoDigitado(texto: string): string {
  return texto.trim().toUpperCase();
}

/**
 * Aplica R10 ao código digitado no evento `eventoId`. Quem chama já conferiu que o evento
 * é do organizador logado (R13); aqui o evento é relido travado, com o status atual.
 */
export async function fazerCheckIn(db: Db, eventoId: string, codigoDigitado: string): Promise<ResultadoDoCheckIn> {
  const codigo = normalizarCodigoDigitado(codigoDigitado);
  if (codigo === "") return resultado("invalido");
  return emTransacao(db, async (tx) => {
    const evento = await travarEvento(tx, eventoId);
    const ingresso = evento ? await buscarIngressoPorCodigo(tx, codigo) : null;
    if (!evento || !ingresso || ingresso.eventoId !== evento.id) return resultado("invalido");
    if (evento.status === "cancelled") return resultado("eventoCancelado");
    if (ingresso.status !== "confirmed") return resultado("naoConfirmado");
    if (ingresso.checkedIn) return resultado("jaUtilizado");
    return resultado((await marcarCheckIn(tx, ingresso.id)) ? "liberada" : "jaUtilizado");
  });
}
