// Identificadores e tokens aleatórios.
import { createHash, randomBytes } from "node:crypto";

const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";

/** Id com prefixo legível, por exemplo novoId("evt") → "evt_k2m9xq4a7p3t". */
export function novoId(prefixo: string, tamanho = 12): string {
  const bytes = randomBytes(tamanho);
  let sufixo = "";
  for (const byte of bytes) sufixo += BASE32[byte % 32];
  return `${prefixo}_${sufixo}`;
}

/** Token secreto para cookies (base64url, 32 bytes). */
export function novoToken(): string {
  return randomBytes(32).toString("base64url");
}

/** O que se guarda no banco no lugar do token. */
export function hashDeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
