// Código do ingresso (R09): 8 caracteres, sem letras e dígitos que se confundem (I, O, 0, 1).
import { randomBytes } from "node:crypto";

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const TAMANHO_DO_CODIGO = 8;

export function novoCodigo(): string {
  let codigo = "";
  for (const byte of randomBytes(TAMANHO_DO_CODIGO)) codigo += ALFABETO[byte % ALFABETO.length];
  return codigo;
}

/** Normaliza o que o organizador digita na porta: maiúsculas, sem espaços. */
export function normalizarCodigo(texto: string): string {
  return texto.replace(/\s+/g, "").toUpperCase();
}
