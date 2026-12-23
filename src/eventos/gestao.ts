// Página de gestão do evento (P02.2, R04): cabeçalho, a seção "dados" de F02 e as
// seções que outras features registram em ExtensoesDeEventos.
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Db } from "../shared/db.js";
import type { Formulario } from "../shared/formulario.js";
import { html, type Html } from "../shared/html.js";
import { pagina } from "../shared/layout.js";
import type { ExtensoesDeEventos } from "./extensoes.js";
import { AVISOS, paginaEventoNaoEncontrado, secaoDeDados } from "./paginas.js";
import { ROTULO_DO_STATUS, type Evento } from "./tipos.js";
import type { ErrosDoEvento } from "./validacao.js";

export interface OpcoesDaGestao {
  status?: number;
  /** Chave de AVISOS (por exemplo, "salvo"). */
  aviso?: string;
  /** Mensagem de erro geral, exibida no topo. */
  erro?: string;
  /** Formulário de dados com erros, para reexibir o que foi digitado. */
  formulario?: { valores: Formulario; erros: ErrosDoEvento };
  /** Resultado de uma ação, entregue à seção de mesmo id (por exemplo, "check-in"). */
  resultados?: Record<string, Html>;
}

export interface DepsDaGestao {
  db: Db;
  extensoes: ExtensoesDeEventos;
}

export async function responderPaginaDeGestao(
  deps: DepsDaGestao,
  req: FastifyRequest,
  reply: FastifyReply,
  evento: Evento,
  opcoes: OpcoesDaGestao = {},
): Promise<FastifyReply> {
  const secoes: Html[] = [secaoDeDados(evento, opcoes.formulario)];
  for (const secao of deps.extensoes.secoes) {
    const resultado = opcoes.resultados?.[secao.id];
    secoes.push(await secao.renderizar({ db: deps.db, evento, ...(resultado ? { resultado } : {}) }));
  }
  const aviso = opcoes.aviso ? AVISOS[opcoes.aviso] : undefined;
  const corpo = html`<p><a href="/organizador">← Seus eventos</a></p>
    <h1>${evento.nome}</h1>
    <p>Status: <strong>${ROTULO_DO_STATUS[evento.status]}</strong></p>
    ${aviso ? html`<p class="sucesso">${aviso}</p>` : ""}
    ${opcoes.erro ? html`<p class="erro">${opcoes.erro}</p>` : ""}
    ${secoes}`;
  return reply
    .code(opcoes.status ?? 200)
    .type("text/html")
    .send(pagina({ titulo: evento.nome, usuario: req.usuario, corpo }));
}

/** 404 sem nenhum dado do evento (R13). */
export function responderEventoNaoEncontrado(req: FastifyRequest, reply: FastifyReply): FastifyReply {
  return reply
    .code(404)
    .type("text/html")
    .send(pagina({ titulo: "Evento não encontrado", usuario: req.usuario, corpo: paginaEventoNaoEncontrado() }));
}
