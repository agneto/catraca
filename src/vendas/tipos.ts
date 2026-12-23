// Ingresso (P03.1): status do brief, check-in à parte, preço pago e canal.

export type StatusDoIngresso = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";
export type Canal = "storefront" | "partner";

/** Rótulos da interface, exatamente como no brief. */
export const ROTULO_DO_INGRESSO: Record<StatusDoIngresso, string> = {
  pending: "pendente",
  confirmed: "confirmado",
  declined: "recusado",
  cancelled: "cancelado",
  refunded: "estornado",
};

/** R05: vagas ocupadas são os ingressos pendentes mais os confirmados. */
export const STATUS_QUE_OCUPAM_VAGA: readonly StatusDoIngresso[] = ["pending", "confirmed"];

export interface Ingresso {
  id: string;
  eventoId: string;
  codigo: string;
  status: StatusDoIngresso;
  checkedIn: boolean;
  precoCentavos: number;
  canal: Canal;
  compradorId: string | null;
  compradorEmail: string;
  criadoEm: Date;
}

export const MENSAGEM_ESGOTADO = "Ingressos esgotados";
export const MENSAGEM_CARTAO_INVALIDO = "Número do cartão deve ter 16 dígitos";
export const MENSAGEM_EVENTO_INDISPONIVEL = "Evento indisponível";
