// Gateway de pagamento (P03.4 e P03.5).
//
// A compra pede a cobrança dentro da sua transação e responde sem esperar (R06).
// A resposta chega depois e passa SEMPRE por aplicarRespostaDoGateway, que só muda
// ingresso ainda pendente (R08, R11). Um gateway real chamaria essa mesma função a
// partir de um webhook; o simulado guarda a resposta combinada em gateway_requests e
// um laço de entrega a aplica quando chega a hora (sobrevive a reinícios do app).
import { emTransacao, type Db, type Tx } from "../shared/db.js";

export interface RegraDoCartao {
  aprovado: boolean;
  /** Faixa do atraso de resposta, em milissegundos, no modo padrão. */
  atrasoMs: readonly [number, number];
}

// Brief: 0001 aprova em 2–5 s; 0002 recusa em 2–5 s; 0003 aprova em 30–40 s;
// 0004 recusa em 30–40 s; qualquer outro final recusa em 2–5 s. As faixas abaixo
// ficam dentro das do brief, com folga nas pontas: o laço de entrega soma até 100 ms,
// e quem mede de fora (recarregando a página) soma o próprio intervalo.
const RAPIDO = [2_200, 4_000] as const;
const LENTO = [31_000, 37_500] as const;

export function regraDoCartao(cartao: string): RegraDoCartao {
  const final = cartao.slice(-4);
  if (final === "0001") return { aprovado: true, atrasoMs: RAPIDO };
  if (final === "0003") return { aprovado: true, atrasoMs: LENTO };
  if (final === "0004") return { aprovado: false, atrasoMs: LENTO };
  return { aprovado: false, atrasoMs: RAPIDO };
}

export function sortearAtraso([minimo, maximo]: readonly [number, number], escala: number): number {
  return Math.round((minimo + Math.random() * (maximo - minimo)) * escala);
}

export const CARTAO_VALIDO = /^\d{16}$/;

/** P03.4: aplica a resposta só se o ingresso ainda estiver pendente. Devolve se mudou. */
export async function aplicarRespostaDoGateway(tx: Tx | Db, ingressoId: string, aprovado: boolean): Promise<boolean> {
  const { rowCount } = await tx.query(
    `UPDATE tickets SET status = $2, decided_at = now()
      WHERE id = $1 AND status = 'pending'`,
    [ingressoId, aprovado ? "confirmed" : "declined"],
  );
  return (rowCount ?? 0) > 0;
}

export interface OpcoesDoGateway {
  /** 1 no modo padrão; menor só nos testes (GATEWAY_DELAY_SCALE). */
  escala: number;
  /** Intervalo do laço de entrega, em ms. */
  intervaloMs: number;
}

export class GatewaySimulado {
  private temporizador: NodeJS.Timeout | null = null;
  private entregando = false;

  constructor(
    private readonly db: Db,
    private readonly opcoes: OpcoesDoGateway,
  ) {}

  /** Chamado pela compra, dentro da transação dela. Não espera a resposta. */
  async solicitarCobranca(tx: Tx, ingressoId: string, cartao: string): Promise<void> {
    const regra = regraDoCartao(cartao);
    const atrasoMs = sortearAtraso(regra.atrasoMs, this.opcoes.escala);
    await tx.query(
      `INSERT INTO gateway_requests (ticket_id, approved, respond_at)
       VALUES ($1, $2, now() + make_interval(secs => $3::double precision / 1000))`,
      [ingressoId, regra.aprovado, atrasoMs],
    );
  }

  /** Entrega as respostas vencidas. Seguro com várias instâncias (SKIP LOCKED). */
  async entregarRespostasVencidas(): Promise<number> {
    return emTransacao(this.db, async (tx) => {
      const { rows } = await tx.query<{ ticket_id: string; approved: boolean }>(
        `SELECT ticket_id, approved FROM gateway_requests
          WHERE delivered_at IS NULL AND respond_at <= clock_timestamp()
          ORDER BY respond_at LIMIT 200
          FOR UPDATE SKIP LOCKED`,
      );
      for (const r of rows) {
        await aplicarRespostaDoGateway(tx, r.ticket_id, r.approved);
        await tx.query("UPDATE gateway_requests SET delivered_at = clock_timestamp() WHERE ticket_id = $1", [r.ticket_id]);
      }
      return rows.length;
    });
  }

  iniciar(): void {
    if (this.temporizador) return;
    this.temporizador = setInterval(() => {
      if (this.entregando) return;
      this.entregando = true;
      this.entregarRespostasVencidas()
        .catch((erro) => console.error("gateway simulado: falha na entrega", erro))
        .finally(() => {
          this.entregando = false;
        });
    }, this.opcoes.intervaloMs);
  }

  async parar(): Promise<void> {
    if (this.temporizador) clearInterval(this.temporizador);
    this.temporizador = null;
    while (this.entregando) await new Promise((r) => setTimeout(r, 5));
  }
}
