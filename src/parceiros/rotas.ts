// F04. API de parceiros: ponto de integração criado na preparação da wave 4.
// A implementação (rotas, autenticação e validação) chega na branch da F04.
import type { FastifyInstance } from "fastify";
import type { Db } from "../shared/db.js";
import type { GatewaySimulado } from "../vendas/gateway.js";

export interface DepsDaApiDeParceiros {
  db: Db;
  gateway: GatewaySimulado;
  /** Chave de parceiro (PARTNER_API_KEY), documentada no README. */
  chave: string;
}

export function registrarApiDeParceiros(_app: FastifyInstance, _deps: DepsDaApiDeParceiros): void {
  // Implementada na F04 (wave 4).
}
