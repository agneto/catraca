// HTML dos formulários de cadastro e login e das páginas provisórias.
import { html, type Html } from "../shared/html.js";

export interface ErrosDeCadastro {
  nome?: string;
  email?: string;
  senha?: string;
  geral?: string;
}

const erroDoCampo = (mensagem?: string): Html | string => (mensagem ? html`<span class="erro">${mensagem}</span>` : "");

export function formularioDeCadastro(valores: { nome?: string; email?: string }, erros: ErrosDeCadastro = {}): Html {
  return html`<h1>Criar conta</h1>
    ${erros.geral ? html`<p class="erro">${erros.geral}</p>` : ""}
    <form class="campos" method="post" action="/cadastro">
      <label>Nome <input name="nome" value="${valores.nome ?? ""}" autocomplete="name"></label>
      ${erroDoCampo(erros.nome)}
      <label>E-mail <input name="email" type="email" value="${valores.email ?? ""}" autocomplete="email"></label>
      ${erroDoCampo(erros.email)}
      <label>Senha <input name="senha" type="password" autocomplete="new-password"></label>
      ${erroDoCampo(erros.senha)}
      <button class="acao" type="submit">Criar conta</button>
    </form>
    <p>Já tem conta? <a href="/entrar">Entrar</a></p>`;
}

export function formularioDeLogin(valores: { email?: string; voltar?: string }, erro?: string): Html {
  return html`<h1>Entrar</h1>
    ${erro ? html`<p class="erro">${erro}</p>` : ""}
    <form class="campos" method="post" action="/entrar">
      <input type="hidden" name="voltar" value="${valores.voltar ?? ""}">
      <label>E-mail <input name="email" type="email" value="${valores.email ?? ""}" autocomplete="email"></label>
      <label>Senha <input name="senha" type="password" autocomplete="current-password"></label>
      <button class="acao" type="submit">Entrar</button>
    </form>
    <p>Ainda não tem conta? <a href="/cadastro">Criar conta</a></p>`;
}

/** Provisória: a vitrine de F03 substitui esta página. */
export function paginaInicialProvisoria(): Html {
  return html`<h1>Catraca</h1><p>Ingressos para eventos pequenos. A vitrine chega em breve.</p>`;
}

/** Provisória: a lista de eventos de F02 substitui esta página. */
export function areaDoOrganizadorProvisoria(nome: string): Html {
  return html`<h1>Área do organizador</h1><p>Olá, ${nome}.</p>`;
}
