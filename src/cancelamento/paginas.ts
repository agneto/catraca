// HTML da seção de cancelamento na página de gestão.
import type { Evento } from "../eventos/tipos.js";
import { html, type Html } from "../shared/html.js";

export function secaoDoCancelamento(evento: Evento, resultado?: Html): Html {
  // Cancelado: F02 já mostra "Evento cancelado"; aqui só aparece o resultado de uma nova tentativa.
  if (evento.status === "cancelled") return resultado ? html`<section class="cartao" id="cancelamento">${resultado}</section>` : html``;
  return html`<section class="cartao" id="cancelamento">
    <h2>Cancelar evento</h2>
    ${
      evento.status === "published"
        ? html`<p>O cancelamento é irreversível: o evento sai da vitrine e da API de parceiros,
            os ingressos confirmados são estornados e os pendentes, cancelados.</p>
          <form method="post" action="/organizador/eventos/${evento.id}/cancelar"
                onsubmit="return confirm('Cancelar o evento? Não dá para desfazer.')">
            <button class="acao" type="submit">Cancelar evento</button>
          </form>`
        : html`<p>Só eventos publicados podem ser cancelados. Um rascunho nunca vendeu ingressos.</p>`
    }
    ${resultado ?? ""}
  </section>`;
}

export function resultadoDoCancelamento(mensagem: string): Html {
  return html`<p class="erro" data-resultado-cancelamento>${mensagem}</p>`;
}
