// SQL da portaria (F05): as contagens do painel (R12) e a marcação atômica do check-in (R10).
import type { Db, Tx } from "../shared/db.js";

type Executor = Db | Tx;

export interface ContagensDoEvento {
  confirmados: number;
  pendentes: number;
  checkIns: number;
  estornados: number;
  receitaCentavos: number;
}

/**
 * R12 numa consulta só. Confirmados contam com ou sem check-in; Check-ins são só os
 * confirmados com check-in; a receita soma o preço GRAVADO em cada ingresso confirmado
 * (R03), nunca o preço atual do evento. Vitrine e API de parceiros contam sem distinção.
 */
export async function contarIngressosDoEvento(db: Executor, eventoId: string): Promise<ContagensDoEvento> {
  const { rows } = await db.query<{
    confirmados: number;
    pendentes: number;
    check_ins: number;
    estornados: number;
    receita: string;
  }>(
    `SELECT count(*) FILTER (WHERE status = 'confirmed')::int                AS confirmados,
            count(*) FILTER (WHERE status = 'pending')::int                  AS pendentes,
            count(*) FILTER (WHERE status = 'confirmed' AND checked_in)::int AS check_ins,
            count(*) FILTER (WHERE status = 'refunded')::int                 AS estornados,
            coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::text AS receita
       FROM tickets
      WHERE event_id = $1`,
    [eventoId],
  );
  const linha = rows[0]!;
  return {
    confirmados: linha.confirmados,
    pendentes: linha.pendentes,
    checkIns: linha.check_ins,
    estornados: linha.estornados,
    receitaCentavos: Number(linha.receita),
  };
}

/**
 * Marca o check-in só se o ingresso estiver confirmado e ainda sem check-in, num UPDATE
 * atômico. Devolve se marcou: de dois check-ins simultâneos do mesmo código, só um marca.
 */
export async function marcarCheckIn(tx: Tx, ingressoId: string): Promise<boolean> {
  const { rowCount } = await tx.query(
    `UPDATE tickets SET checked_in = true, checked_in_at = now()
      WHERE id = $1 AND status = 'confirmed' AND NOT checked_in`,
    [ingressoId],
  );
  return (rowCount ?? 0) > 0;
}
