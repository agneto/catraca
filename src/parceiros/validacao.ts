// Validação do corpo da compra pela API (spec, seção 4). O que não passa aqui é
// 422 invalid_request, antes de olhar o evento (ordem do brief: corpo → evento → vaga).

export interface PedidoDoParceiro {
  buyerEmail: string;
  cardNumber: string;
}

const TAMANHO_MAXIMO_DO_EMAIL = 254;
/** algo@dominio.tld: sem espaços, um só @, domínio com ponto e sem partes vazias. */
const FORMATO_DO_EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const CARACTERE_DE_CONTROLE = /[\u0000-\u001f\u007f]/;
const FORMATO_DO_CARTAO = /^[0-9]{16}$/;
/** Ids do produto são "evt_..." e "tkt_..."; outra coisa nem chega ao banco. */
const FORMATO_DE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Só JSON é corpo válido: outro tipo de conteúdo (formulário, texto) é inválido. */
export function corpoEmJson(tipoDoConteudo: string | undefined): boolean {
  return tipoDoConteudo?.split(";")[0]?.trim().toLowerCase() === "application/json";
}

function emailValido(valor: unknown): valor is string {
  return (
    typeof valor === "string" &&
    valor.length <= TAMANHO_MAXIMO_DO_EMAIL &&
    !CARACTERE_DE_CONTROLE.test(valor) &&
    FORMATO_DO_EMAIL.test(valor)
  );
}

function cartaoValido(valor: unknown): valor is string {
  return typeof valor === "string" && FORMATO_DO_CARTAO.test(valor);
}

/** Devolve o pedido, ou null se o corpo for inválido (tipo, campo faltando, tipo errado, formato). */
export function validarPedidoDeCompra(tipoDoConteudo: string | undefined, corpo: unknown): PedidoDoParceiro | null {
  if (!corpoEmJson(tipoDoConteudo)) return null;
  if (typeof corpo !== "object" || corpo === null || Array.isArray(corpo)) return null;
  const { buyerEmail, cardNumber } = corpo as Record<string, unknown>;
  if (!emailValido(buyerEmail) || !cartaoValido(cardNumber)) return null;
  return { buyerEmail, cardNumber };
}

export function idPlausivel(id: string): boolean {
  return FORMATO_DE_ID.test(id);
}
