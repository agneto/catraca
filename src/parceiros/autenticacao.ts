// P04.2: autenticação da API de parceiros pelo cabeçalho X-Api-Key.
//
// Roda como hook onRequest no prefixo /api/partner, antes de qualquer leitura do corpo:
// é o primeiro erro da ordem do brief (chave → corpo → evento → vaga), e uma rota nova
// sob o prefixo já nasce protegida.
import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { responderErro } from "./respostas.js";

const resumo = (texto: string): Buffer => createHash("sha256").update(texto, "utf8").digest();

/**
 * Compara em tempo constante. Os dois lados viram hashes SHA-256 do mesmo tamanho,
 * então nem o tamanho da chave certa vaza pelo tempo de resposta.
 */
export function chaveConfere(recebida: unknown, esperada: string): boolean {
  if (typeof recebida !== "string" || recebida === "" || esperada === "") return false;
  return timingSafeEqual(resumo(recebida), resumo(esperada));
}

export function exigirChaveDeParceiro(esperada: string) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    if (chaveConfere(req.headers["x-api-key"], esperada)) return undefined;
    return responderErro(reply, "unauthorized");
  };
}
