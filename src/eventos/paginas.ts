// HTML da área do organizador: lista, formulário e a seção "dados" da página de gestão.
import { formatarDataHora, paraValorDeInput } from "../shared/datas.js";
import { formatarReais, paraValorDeCampo } from "../shared/dinheiro.js";
import type { Formulario } from "../shared/formulario.js";
import { html, type Html } from "../shared/html.js";
import { ROTULO_DO_STATUS, type Evento } from "./tipos.js";
import type { ErrosDoEvento } from "./validacao.js";

export const AVISOS: Record<string, string> = {
  criado: "Evento criado como rascunho.",
  salvo: "Alterações salvas.",
  publicado: "Evento publicado. Ele já aparece na vitrine e na API de parceiros.",
};

export function listaDeEventos(eventos: Evento[]): Html {
  return html`<h1>Área do organizador</h1>
    <p><a href="/organizador/eventos/novo">Novo evento</a></p>
    ${
      eventos.length === 0
        ? html`<p>Você ainda não tem eventos.</p>`
        : html`<table>
            <thead><tr><th>Evento</th><th>Início</th><th>Status</th><th>Lotação</th><th>Preço</th></tr></thead>
            <tbody>${eventos.map(
              (e) => html`<tr>
                <td><a href="/organizador/eventos/${e.id}">${e.nome}</a></td>
                <td>${formatarDataHora(e.inicio)}</td>
                <td>${ROTULO_DO_STATUS[e.status]}</td>
                <td>${e.lotacao}</td>
                <td>${formatarReais(e.precoCentavos)}</td>
              </tr>`,
            )}</tbody>
          </table>`
    }`;
}

const erroDoCampo = (mensagem?: string): Html | string => (mensagem ? html`<span class="erro">${mensagem}</span>` : "");

export function valoresDoEvento(e: Evento): Formulario {
  return {
    nome: e.nome,
    local: e.local,
    inicio: paraValorDeInput(e.inicio),
    lotacao: String(e.lotacao),
    preco: paraValorDeCampo(e.precoCentavos),
  };
}

export function formularioDeEvento(acao: string, botao: string, valores: Formulario, erros: ErrosDoEvento = {}): Html {
  return html`<form class="campos" method="post" action="${acao}">
    ${erros.geral ? html`<p class="erro">${erros.geral}</p>` : ""}
    <label>Nome <input name="nome" value="${valores.nome ?? ""}"></label> ${erroDoCampo(erros.nome)}
    <label>Data e hora de início <input name="inicio" type="datetime-local" value="${valores.inicio ?? ""}"></label>
    ${erroDoCampo(erros.inicio)}
    <label>Local <input name="local" value="${valores.local ?? ""}"></label> ${erroDoCampo(erros.local)}
    <label>Lotação <input name="lotacao" type="number" min="1" step="1" value="${valores.lotacao ?? ""}"></label>
    ${erroDoCampo(erros.lotacao)}
    <label>Preço (R$) <input name="preco" inputmode="decimal" value="${valores.preco ?? ""}" placeholder="100,00"></label>
    ${erroDoCampo(erros.preco)}
    <button class="acao" type="submit">${botao}</button>
  </form>`;
}

export function paginaNovoEvento(valores: Formulario, erros: ErrosDoEvento = {}): Html {
  return html`<h1>Novo evento</h1>
    <p>O evento nasce como rascunho e só aparece na vitrine depois de publicado.</p>
    ${formularioDeEvento("/organizador/eventos", "Criar evento", valores, erros)}
    <p><a href="/organizador">Voltar</a></p>`;
}

/** Seção "dados" da página de gestão (ordem 10). */
export function secaoDeDados(evento: Evento, formulario?: { valores: Formulario; erros: ErrosDoEvento }): Html {
  if (evento.status === "cancelled") {
    return html`<section class="cartao" id="dados">
      <h2>Dados do evento</h2>
      <p class="aviso"><strong>Evento cancelado</strong>. Ele não pode mais ser editado nem publicado.</p>
      <p>${formatarDataHora(evento.inicio)} · ${evento.local} · lotação ${evento.lotacao} · ${formatarReais(evento.precoCentavos)}</p>
    </section>`;
  }
  const valores = formulario?.valores ?? valoresDoEvento(evento);
  return html`<section class="cartao" id="dados">
    <h2>Dados do evento</h2>
    ${formularioDeEvento(`/organizador/eventos/${evento.id}`, "Salvar alterações", valores, formulario?.erros)}
    ${
      evento.status === "draft"
        ? html`<form method="post" action="/organizador/eventos/${evento.id}/publicar">
            <button class="acao" type="submit">Publicar evento</button>
          </form>`
        : ""
    }
  </section>`;
}

export function paginaEventoNaoEncontrado(): Html {
  return html`<h1>Evento não encontrado</h1>
    <p>Este evento não existe ou não pertence à sua conta.</p>
    <p><a href="/organizador">Voltar para os seus eventos</a></p>`;
}
