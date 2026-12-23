// SQL de eventos. As consultas da área do organizador sempre filtram pelo dono (R13).
import type { Db, Tx } from "../shared/db.js";
import { novoId } from "../shared/ids.js";
import type { Evento, StatusDoEvento } from "./tipos.js";

type Executor = Db | Tx;

interface LinhaEvento {
  id: string;
  organizer_id: string;
  name: string;
  venue: string;
  starts_at: Date;
  capacity: number;
  price_cents: number;
  status: StatusDoEvento;
}

const COLUNAS = "id, organizer_id, name, venue, starts_at, capacity, price_cents, status";

const paraEvento = (l: LinhaEvento): Evento => ({
  id: l.id,
  organizadorId: l.organizer_id,
  nome: l.name,
  local: l.venue,
  inicio: l.starts_at,
  lotacao: l.capacity,
  precoCentavos: l.price_cents,
  status: l.status,
});

export interface DadosDoEvento {
  nome: string;
  local: string;
  inicio: Date;
  lotacao: number;
  precoCentavos: number;
}

export async function criarEvento(db: Executor, organizadorId: string, dados: DadosDoEvento): Promise<Evento> {
  const { rows } = await db.query<LinhaEvento>(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUNAS}`,
    [novoId("evt"), organizadorId, dados.nome, dados.local, dados.inicio, dados.lotacao, dados.precoCentavos],
  );
  return paraEvento(rows[0]!);
}

/** R13: devolve o evento só se ele for do organizador. */
export async function buscarEventoDoOrganizador(db: Executor, id: string, organizadorId: string): Promise<Evento | null> {
  const { rows } = await db.query<LinhaEvento>(`SELECT ${COLUNAS} FROM events WHERE id = $1 AND organizer_id = $2`, [
    id,
    organizadorId,
  ]);
  return rows[0] ? paraEvento(rows[0]) : null;
}

export async function listarEventosDoOrganizador(db: Executor, organizadorId: string): Promise<Evento[]> {
  const { rows } = await db.query<LinhaEvento>(
    `SELECT ${COLUNAS} FROM events WHERE organizer_id = $1 ORDER BY starts_at, created_at`,
    [organizadorId],
  );
  return rows.map(paraEvento);
}

/**
 * Trava a linha do evento até o fim da transação (SELECT ... FOR UPDATE).
 * Toda escrita que mexe em vagas (compra, lotação, cancelamento) passa por aqui (R05, R07).
 */
export async function travarEvento(tx: Tx, id: string): Promise<Evento | null> {
  const { rows } = await tx.query<LinhaEvento>(`SELECT ${COLUNAS} FROM events WHERE id = $1 FOR UPDATE`, [id]);
  return rows[0] ? paraEvento(rows[0]) : null;
}

export async function atualizarEvento(tx: Tx, id: string, dados: DadosDoEvento): Promise<void> {
  await tx.query(
    `UPDATE events SET name = $2, venue = $3, starts_at = $4, capacity = $5, price_cents = $6, updated_at = now()
      WHERE id = $1`,
    [id, dados.nome, dados.local, dados.inicio, dados.lotacao, dados.precoCentavos],
  );
}

export async function marcarPublicado(tx: Tx, id: string): Promise<void> {
  await tx.query("UPDATE events SET status = 'published', published_at = now(), updated_at = now() WHERE id = $1", [id]);
}

/** P02.3: eventos à venda, do mais próximo ao mais distante. */
export async function listarEventosAVenda(db: Executor): Promise<Evento[]> {
  const { rows } = await db.query<LinhaEvento>(
    `SELECT ${COLUNAS} FROM events WHERE status = 'published' ORDER BY starts_at, created_at`,
  );
  return rows.map(paraEvento);
}

export async function buscarEvento(db: Executor, id: string): Promise<Evento | null> {
  const { rows } = await db.query<LinhaEvento>(`SELECT ${COLUNAS} FROM events WHERE id = $1`, [id]);
  return rows[0] ? paraEvento(rows[0]) : null;
}
