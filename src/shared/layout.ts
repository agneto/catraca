// Layout comum das páginas: documento HTML, cabeçalho e navegação conforme o papel.
import { html, type Html } from "./html.js";

export type PapelNaPagina = "organizer" | "participant";

export interface UsuarioNaPagina {
  nome: string;
  papel: PapelNaPagina;
}

export interface OpcoesDePagina {
  titulo: string;
  usuario: UsuarioNaPagina | null;
  corpo: Html;
}

const ESTILO = `
  body { font-family: system-ui, sans-serif; margin: 0; color: #1d1d1f; background: #fafafa; }
  header { background: #222; color: #fff; padding: .75rem 1.5rem; display: flex; gap: 1.25rem; align-items: center; flex-wrap: wrap; }
  header a, header button { color: #fff; text-decoration: none; background: none; border: 0; font: inherit; cursor: pointer; padding: 0; }
  header .marca { font-weight: 700; margin-right: auto; }
  main { max-width: 52rem; margin: 1.5rem auto; padding: 0 1.5rem; }
  form.campos { display: grid; gap: .6rem; max-width: 26rem; }
  label { display: grid; gap: .2rem; }
  input, select { padding: .45rem; font: inherit; }
  button.acao { padding: .5rem .9rem; font: inherit; cursor: pointer; }
  .erro { color: #b00020; }
  .aviso { background: #fff4ce; padding: .6rem .8rem; border-radius: 4px; }
  .sucesso { background: #dff6dd; padding: .6rem .8rem; border-radius: 4px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: .4rem .5rem; border-bottom: 1px solid #ddd; }
  .cartao { background: #fff; border: 1px solid #e3e3e3; border-radius: 6px; padding: 1rem; margin-bottom: 1rem; }
`;

function navegacao(usuario: UsuarioNaPagina | null): Html {
  return html`<header>
    <a class="marca" href="/">Catraca</a>
    <a href="/">Vitrine</a>
    ${usuario?.papel === "participant" ? html`<a href="/meus-ingressos">Meus ingressos</a>` : ""}
    ${usuario?.papel === "organizer" ? html`<a href="/organizador">Área do organizador</a>` : ""}
    ${
      usuario
        ? html`<span>${usuario.nome}</span>
            <form method="post" action="/sair"><button type="submit">Sair</button></form>`
        : html`<a href="/entrar">Entrar</a> <a href="/cadastro">Criar conta</a>`
    }
  </header>`;
}

export function pagina({ titulo, usuario, corpo }: OpcoesDePagina): string {
  return html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo} · Catraca</title>
<style>${ESTILO}</style>
</head>
<body>
${navegacao(usuario)}
<main>
${corpo}
</main>
</body>
</html>`.valor;
}
