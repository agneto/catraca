// HTML das seções da portaria na página de gestão: painel (R12) e check-in (R10).
import type { Evento } from "../eventos/tipos.js";
import { formatarReais } from "../shared/dinheiro.js";
import { html, type Html } from "../shared/html.js";
import type { ResultadoDoCheckIn } from "./checkin.js";
import type { Painel } from "./painel.js";

/** Rótulos de R12 e o `data-painel` de cada número, na ordem do brief. */
const LINHAS_DO_PAINEL: ReadonlyArray<{ rotulo: string; chave: string; valor: (p: Painel) => string | number }> = [
  { rotulo: "Confirmados", chave: "confirmados", valor: (p) => p.confirmados },
  { rotulo: "Pendentes", chave: "pendentes", valor: (p) => p.pendentes },
  { rotulo: "Check-ins", chave: "check-ins", valor: (p) => p.checkIns },
  { rotulo: "Vagas disponíveis", chave: "vagas-disponiveis", valor: (p) => p.vagasDisponiveis },
  { rotulo: "Receita", chave: "receita", valor: (p) => formatarReais(p.receitaCentavos) },
  { rotulo: "Estornados", chave: "estornados", valor: (p) => p.estornados },
];

/** Seção "painel" (ordem 20). */
export function secaoDoPainel(painel: Painel): Html {
  return html`<section class="cartao" id="painel">
    <h2>Painel</h2>
    <table>
      <tbody>${LINHAS_DO_PAINEL.map(
        (l) => html`<tr><th scope="row">${l.rotulo}</th><td data-painel="${l.chave}">${l.valor(painel)}</td></tr>`,
      )}</tbody>
    </table>
  </section>`;
}

/** A mensagem de R10, sozinha (texto exato, sem nada em volta) no elemento `data-resultado-check-in`. */
export function resultadoDoCheckIn(resultado: ResultadoDoCheckIn): Html {
  const classe = resultado.situacao === "liberada" ? "sucesso" : "aviso";
  return html`<p class="${classe}" role="status" data-resultado-check-in>${resultado.mensagem}</p>`;
}

/**
 * Seção "check-in" (ordem 30): o campo do código e, logo abaixo, o resultado. Depois de um
 * check-in, o campo volta vazio e com o foco, pronto para o próximo código.
 */
export function secaoDoCheckIn(evento: Evento, resultado?: Html): Html {
  const foco = resultado ? html` autofocus` : "";
  return html`<section class="cartao" id="check-in">
    <h2>Check-in</h2>
    <form class="campos" method="post" action="/organizador/eventos/${evento.id}/check-in">
      <label>Código do ingresso
        <input name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false"${foco}>
      </label>
      <button class="acao" type="submit">Fazer check-in</button>
    </form>
    ${resultado ?? ""}
  </section>`;
}
