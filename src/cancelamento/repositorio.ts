// SQL do cancelamento (F06): a transição terminal do evento e o efeito nos ingressos.
import type { Tx } from "../shared/db.js";

export interface EfeitoNosIngressos {
  estornados: number;
  cancelados: number;
}

/**
 * R11, numa transação que já travou o evento (P02.4):
 *  - o evento passa a `cancelled` (terminal: F02 já o trata como somente leitura);
 *  - confirmados → `refunded`; pendentes → `cancelled`.
 * Uma resposta do gateway que chegue depois só muda ingresso `pending` (P03.4), então
 * não desfaz nada disto (R08, R11).
 */
export async function cancelarEventoEIngressos(tx: Tx, eventoId: string): Promise<EfeitoNosIngressos> {
  await tx.query(
    `UPDATE events SET status = 'cancelled', cancelled_at = now(), updated_at = now()
      WHERE id = $1 AND status = 'published'`,
    [eventoId],
  );
  const { rows } = await tx.query<{ status: string; n: number }>(
    `WITH alterados AS (
       UPDATE tickets
          SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END,
              decided_at = coalesce(decided_at, now())
        WHERE event_id = $1 AND status IN ('confirmed', 'pending')
        RETURNING status
     )
     SELECT status, count(*)::int AS n FROM alterados GROUP BY status`,
    [eventoId],
  );
  const contagem = new Map(rows.map((r) => [r.status, r.n]));
  return { estornados: contagem.get("refunded") ?? 0, cancelados: contagem.get("cancelled") ?? 0 };
}
