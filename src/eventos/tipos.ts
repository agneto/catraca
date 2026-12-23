// Evento (P02.1) e o que significa estar à venda (P02.3).

export type StatusDoEvento = "draft" | "published" | "cancelled";

export interface Evento {
  id: string;
  organizadorId: string;
  nome: string;
  local: string;
  inicio: Date;
  lotacao: number;
  precoCentavos: number;
  status: StatusDoEvento;
}

export const ROTULO_DO_STATUS: Record<StatusDoEvento, string> = {
  draft: "Rascunho",
  published: "Publicado",
  cancelled: "Cancelado",
};

/** P02.3 (R02): só evento publicado e não cancelado está à venda. */
export function estaAVenda(evento: Pick<Evento, "status">): boolean {
  return evento.status === "published";
}

/** O estado cancelado é terminal: nada mais muda no evento (R11; a transição é de F06). */
export function podeSerAlterado(evento: Pick<Evento, "status">): boolean {
  return evento.status !== "cancelled";
}

export const MENSAGEM_EVENTO_CANCELADO = "Evento cancelado não pode ser alterado";
