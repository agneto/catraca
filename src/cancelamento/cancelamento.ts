// Cancelamento de evento (P06.2, R11): irreversível, só de evento publicado.
//
// A transação trava o evento (P02.4) antes de mudar qualquer coisa. Assim o cancelamento
// fica serializado com as compras (que também travam o evento e, depois dele, encontram o
// evento fora de venda), com a redução de lotação e com o check-in (F05).
import { travarEvento } from "../eventos/repositorio.js";
import { emTransacao, type Db } from "../shared/db.js";
import { cancelarEventoEIngressos, type EfeitoNosIngressos } from "./repositorio.js";

export const MENSAGEM_SO_PUBLICADOS = "Só eventos publicados podem ser cancelados";

export type ResultadoDoCancelamento =
  | { ok: true; efeito: EfeitoNosIngressos }
  | { ok: false; motivo: "nao_encontrado" | "nao_publicado" };

export async function cancelarEvento(db: Db, eventoId: string): Promise<ResultadoDoCancelamento> {
  return emTransacao(db, async (tx) => {
    const evento = await travarEvento(tx, eventoId);
    if (!evento) return { ok: false, motivo: "nao_encontrado" };
    if (evento.status !== "published") return { ok: false, motivo: "nao_publicado" };
    return { ok: true, efeito: await cancelarEventoEIngressos(tx, evento.id) };
  });
}
