// SQL de ingressos e vagas.
import type { Db, Tx } from "../shared/db.js";
import { novoId } from "../shared/ids.js";
import type { Canal, Ingresso, StatusDoIngresso } from "./tipos.js";

type Executor = Db | Tx;

interface LinhaIngresso {
  id: string;
  event_id: string;
  code: string;
  status: StatusDoIngresso;
  checked_in: boolean;
  price_cents: number;
  channel: Canal;
  buyer_user_id: string | null;
  buyer_email: string;
  created_at: Date;
}

const COLUNAS = "id, event_id, code, status, checked_in, price_cents, channel, buyer_user_id, buyer_email, created_at";

const paraIngresso = (l: LinhaIngresso): Ingresso => ({
  id: l.id,
  eventoId: l.event_id,
  codigo: l.code,
  status: l.status,
  checkedIn: l.checked_in,
  precoCentavos: l.price_cents,
  canal: l.channel,
  compradorId: l.buyer_user_id,
  compradorEmail: l.buyer_email,
  criadoEm: l.created_at,
});

/** R05: pendentes + confirmados. Chame com o evento travado quando for decidir uma venda. */
export async function contarVagasOcupadas(db: Executor, eventoId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')",
    [eventoId],
  );
  return rows[0]?.n ?? 0;
}

/** Vagas ocupadas de vários eventos de uma vez (vitrine e listagem da API). */
export async function contarVagasOcupadasPorEvento(db: Executor, eventoIds: string[]): Promise<Map<string, number>> {
  const mapa = new Map<string, number>(eventoIds.map((id) => [id, 0]));
  if (eventoIds.length === 0) return mapa;
  const { rows } = await db.query<{ event_id: string; n: number }>(
    `SELECT event_id, count(*)::int AS n FROM tickets
      WHERE event_id = ANY($1) AND status IN ('pending', 'confirmed') GROUP BY event_id`,
    [eventoIds],
  );
  for (const r of rows) mapa.set(r.event_id, r.n);
  return mapa;
}

export interface NovoIngresso {
  eventoId: string;
  codigo: string;
  precoCentavos: number;
  canal: Canal;
  compradorId: string | null;
  compradorEmail: string;
  finalDoCartao: string;
}

/** Insere o ingresso pendente; devolve null se o código já existir (quem chama sorteia outro). */
export async function inserirIngresso(tx: Tx, novo: NovoIngresso): Promise<Ingresso | null> {
  const { rows } = await tx.query<LinhaIngresso>(
    `INSERT INTO tickets (id, event_id, code, price_cents, channel, buyer_user_id, buyer_email, card_last4)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (code) DO NOTHING
     RETURNING ${COLUNAS}`,
    [novoId("tkt"), novo.eventoId, novo.codigo, novo.precoCentavos, novo.canal, novo.compradorId, novo.compradorEmail, novo.finalDoCartao],
  );
  return rows[0] ? paraIngresso(rows[0]) : null;
}

export async function buscarIngresso(db: Executor, id: string): Promise<Ingresso | null> {
  const { rows } = await db.query<LinhaIngresso>(`SELECT ${COLUNAS} FROM tickets WHERE id = $1`, [id]);
  return rows[0] ? paraIngresso(rows[0]) : null;
}

export async function buscarIngressoPorCodigo(db: Executor, codigo: string): Promise<Ingresso | null> {
  const { rows } = await db.query<LinhaIngresso>(`SELECT ${COLUNAS} FROM tickets WHERE code = $1`, [codigo]);
  return rows[0] ? paraIngresso(rows[0]) : null;
}

export async function listarIngressosDoEvento(db: Executor, eventoId: string): Promise<Ingresso[]> {
  const { rows } = await db.query<LinhaIngresso>(`SELECT ${COLUNAS} FROM tickets WHERE event_id = $1 ORDER BY created_at`, [
    eventoId,
  ]);
  return rows.map(paraIngresso);
}

export interface IngressoDoParticipante extends Ingresso {
  eventoNome: string;
  eventoInicio: Date;
}

export async function listarIngressosDoParticipante(db: Executor, usuarioId: string): Promise<IngressoDoParticipante[]> {
  const { rows } = await db.query<LinhaIngresso & { event_name: string; event_starts_at: Date }>(
    `SELECT t.id, t.event_id, t.code, t.status, t.checked_in, t.price_cents, t.channel, t.buyer_user_id,
            t.buyer_email, t.created_at, e.name AS event_name, e.starts_at AS event_starts_at
       FROM tickets t JOIN events e ON e.id = t.event_id
      WHERE t.buyer_user_id = $1
      ORDER BY t.created_at DESC`,
    [usuarioId],
  );
  return rows.map((r) => ({ ...paraIngresso(r), eventoNome: r.event_name, eventoInicio: r.event_starts_at }));
}
