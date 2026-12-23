// Vagas (P03.3, R05) e a regra de lotação na edição (R03), registrada em F02.
import type { ExtensoesDeEventos } from "../eventos/extensoes.js";
import type { Evento } from "../eventos/tipos.js";
import type { Db } from "../shared/db.js";
import { contarVagasOcupadas, contarVagasOcupadasPorEvento } from "./repositorio.js";

export interface Vagas {
  ocupadas: number;
  disponiveis: number;
}

/** R05: disponíveis = lotação − ocupadas; em evento cancelado, zero. */
export function calcularVagas(evento: Pick<Evento, "lotacao" | "status">, ocupadas: number): Vagas {
  const disponiveis = evento.status === "cancelled" ? 0 : Math.max(0, evento.lotacao - ocupadas);
  return { ocupadas, disponiveis };
}

export async function vagasDoEvento(db: Db, evento: Evento): Promise<Vagas> {
  return calcularVagas(evento, await contarVagasOcupadas(db, evento.id));
}

export async function vagasDosEventos(db: Db, eventos: Evento[]): Promise<Map<string, Vagas>> {
  const ocupadas = await contarVagasOcupadasPorEvento(db, eventos.map((e) => e.id));
  return new Map(eventos.map((e) => [e.id, calcularVagas(e, ocupadas.get(e.id) ?? 0)]));
}

/** R03: registrada no ponto de extensão P02.4; roda com o evento travado pela edição. */
export function registrarRegraDeLotacao(extensoes: ExtensoesDeEventos): void {
  extensoes.adicionarValidadorDeLotacao(async (tx, evento, novaLotacao) => {
    const ocupadas = await contarVagasOcupadas(tx, evento.id);
    return novaLotacao < ocupadas ? `A lotação não pode ficar menor que as vagas ocupadas (${ocupadas})` : null;
  });
}
