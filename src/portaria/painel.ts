// Painel do evento (P05.2, R12): os seis números, a partir do estado dos ingressos.
import type { Evento } from "../eventos/tipos.js";
import type { Db } from "../shared/db.js";
import { calcularVagas } from "../vendas/vagas.js";
import { contarIngressosDoEvento } from "./repositorio.js";

export interface Painel {
  /** `confirmed`, com ou sem check-in. */
  confirmados: number;
  /** `pending`. */
  pendentes: number;
  /** `confirmed` com check-in. */
  checkIns: number;
  /** R05: lotação − (pendentes + confirmados); zero em evento cancelado. */
  vagasDisponiveis: number;
  /** Soma do preço pago (gravado no ingresso) pelos confirmados, em centavos. */
  receitaCentavos: number;
  /** `refunded`. */
  estornados: number;
}

export async function calcularPainel(db: Db, evento: Evento): Promise<Painel> {
  const contagens = await contarIngressosDoEvento(db, evento.id);
  const vagas = calcularVagas(evento, contagens.pendentes + contagens.confirmados);
  return {
    confirmados: contagens.confirmados,
    pendentes: contagens.pendentes,
    checkIns: contagens.checkIns,
    vagasDisponiveis: vagas.disponiveis,
    receitaCentavos: contagens.receitaCentavos,
    estornados: contagens.estornados,
  };
}
