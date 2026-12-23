// F05. Check-in e painel: ponto de integração criado na preparação da wave 4.
// A implementação (seções da página de gestão e rota do check-in) chega na branch da F05.
import type { FastifyInstance } from "fastify";
import type { ExtensoesDeEventos } from "../eventos/extensoes.js";
import type { Db } from "../shared/db.js";

export interface DepsDaPortaria {
  db: Db;
  extensoes: ExtensoesDeEventos;
}

export function registrarPortaria(_app: FastifyInstance, _deps: DepsDaPortaria): void {
  // Implementada na F05 (wave 4).
}
