// HTML da vitrine e de "Meus ingressos".
import type { Usuario } from "../contas/tipos.js";
import type { Evento } from "../eventos/tipos.js";
import { formatarDataHora } from "../shared/datas.js";
import { formatarReais } from "../shared/dinheiro.js";
import { html, type Html } from "../shared/html.js";
import type { IngressoDoParticipante } from "./repositorio.js";
import { MENSAGEM_ESGOTADO, ROTULO_DO_INGRESSO } from "./tipos.js";
import type { Vagas } from "./vagas.js";

function areaDeCompra(evento: Evento, vagas: Vagas, usuario: Usuario | null): Html {
  if (vagas.disponiveis === 0) return html`<p class="aviso"><strong>${MENSAGEM_ESGOTADO}</strong></p>`;
  if (!usuario) return html`<p><a href="/entrar?voltar=%2F">Entre</a> ou <a href="/cadastro">crie uma conta</a> para comprar.</p>`;
  if (usuario.papel !== "participant") return html`<p>Compras são feitas com uma conta de participante.</p>`;
  return html`<form class="campos" method="post" action="/eventos/${evento.id}/comprar">
    <label>Número do cartão (16 dígitos)
      <input name="cartao" inputmode="numeric" autocomplete="cc-number" placeholder="4000000000000001">
    </label>
    <button class="acao" type="submit">Comprar ingresso</button>
  </form>`;
}

export function vitrine(eventos: Evento[], vagas: Map<string, Vagas>, usuario: Usuario | null, mensagem?: Html): Html {
  return html`<h1>Vitrine</h1>
    ${mensagem ?? ""}
    ${
      eventos.length === 0
        ? html`<p>Nenhum evento à venda no momento.</p>`
        : eventos.map((e) => {
            const v = vagas.get(e.id) ?? { ocupadas: 0, disponiveis: 0 };
            return html`<article class="cartao" id="${e.id}">
              <h2>${e.nome}</h2>
              <p>${formatarDataHora(e.inicio)} · ${e.local}</p>
              <p>${formatarReais(e.precoCentavos)} · Vagas disponíveis: ${v.disponiveis}</p>
              ${areaDeCompra(e, v, usuario)}
            </article>`;
          })
    }`;
}

export function meusIngressos(ingressos: IngressoDoParticipante[], mensagem?: string): Html {
  return html`<h1>Meus ingressos</h1>
    ${mensagem ? html`<p class="sucesso">${mensagem}</p>` : ""}
    ${
      ingressos.length === 0
        ? html`<p>Você ainda não comprou ingressos. <a href="/">Ver a vitrine</a></p>`
        : html`<p>Recarregue a página para ver o status mais recente.</p>
          <table>
            <thead><tr><th>Evento</th><th>Data</th><th>Status</th><th>Código</th></tr></thead>
            <tbody>${ingressos.map(
              (i) => html`<tr id="${i.id}">
                <td>${i.eventoNome}</td>
                <td>${formatarDataHora(i.eventoInicio)}</td>
                <td>${ROTULO_DO_INGRESSO[i.status]}</td>
                <td><code>${i.codigo}</code></td>
              </tr>`,
            )}</tbody>
          </table>`
    }`;
}
