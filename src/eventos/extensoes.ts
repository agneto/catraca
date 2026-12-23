// Pontos de extensão que F02 oferece às outras features.
//  - P02.4: validadores da nova lotação, chamados na edição, dentro da transação que
//    trava o evento. F03 registra aqui a regra "lotação ≥ vagas ocupadas" (R03).
//  - P02.2: seções da página de gestão. F05 registra painel e check-in; F06, o cancelamento.
import type { Db, Tx } from "../shared/db.js";
import type { Html } from "../shared/html.js";
import type { Evento } from "./tipos.js";

/** Devolve a mensagem de erro (para o campo lotação) ou null se a mudança é válida. */
export type ValidadorDeLotacao = (tx: Tx, evento: Evento, novaLotacao: number) => Promise<string | null>;

export interface ContextoDaSecao {
  db: Db;
  evento: Evento;
  /** Resultado de uma ação desta seção (por exemplo, a mensagem do check-in). */
  resultado?: Html;
}

export interface SecaoDeGestao {
  /** Identificador estável, usado para entregar o resultado de uma ação à seção certa. */
  id: string;
  /** Posição na página, menor primeiro. A seção "dados" de F02 tem ordem 10. */
  ordem: number;
  renderizar(contexto: ContextoDaSecao): Promise<Html>;
}

export class ExtensoesDeEventos {
  private readonly validadores: ValidadorDeLotacao[] = [];
  private readonly listaDeSecoes: SecaoDeGestao[] = [];

  adicionarValidadorDeLotacao(validador: ValidadorDeLotacao): void {
    this.validadores.push(validador);
  }

  adicionarSecao(secao: SecaoDeGestao): void {
    if (this.listaDeSecoes.some((s) => s.id === secao.id)) throw new Error(`Seção duplicada: ${secao.id}`);
    this.listaDeSecoes.push(secao);
    this.listaDeSecoes.sort((a, b) => a.ordem - b.ordem);
  }

  get secoes(): readonly SecaoDeGestao[] {
    return this.listaDeSecoes;
  }

  /** Primeira mensagem de erro dos validadores, ou null. */
  async validarLotacao(tx: Tx, evento: Evento, novaLotacao: number): Promise<string | null> {
    for (const validador of this.validadores) {
      const erro = await validador(tx, evento, novaLotacao);
      if (erro) return erro;
    }
    return null;
  }
}
