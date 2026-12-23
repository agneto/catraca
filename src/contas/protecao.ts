// Proteção por papel (P01.2).
//  - Área de organizador: tudo em /organizador e abaixo, por prefixo. Uma rota nova
//    da área já nasce protegida.
//  - Rotas de participante: pré-handler exigirParticipante.
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { html } from "../shared/html.js";
import { pagina } from "../shared/layout.js";
import type { Papel } from "./tipos.js";

export function ehAreaDoOrganizador(url: string): boolean {
  const caminho = url.split("?")[0] ?? "";
  return caminho === "/organizador" || caminho.startsWith("/organizador/");
}

function paraLogin(req: FastifyRequest, reply: FastifyReply): FastifyReply {
  return reply.redirect(`/entrar?voltar=${encodeURIComponent(req.url)}`, 303);
}

function acessoRestrito(req: FastifyRequest, reply: FastifyReply): FastifyReply {
  const corpo = html`<h1>Acesso restrito</h1>
    <p>Esta página não está disponível para a sua conta.</p>
    <p><a href="/">Voltar para a vitrine</a></p>`;
  return reply.code(403).type("text/html").send(pagina({ titulo: "Acesso restrito", usuario: req.usuario, corpo }));
}

async function exigirPapel(papel: Papel, req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | void> {
  if (!req.usuario) return paraLogin(req, reply);
  if (req.usuario.papel !== papel) return acessoRestrito(req, reply);
}

export function registrarProtecaoDaAreaDoOrganizador(app: FastifyInstance): void {
  app.addHook("onRequest", async (req, reply) => {
    if (ehAreaDoOrganizador(req.url)) return exigirPapel("organizer", req, reply);
  });
}

/** Pré-handler para rotas de participante (comprar, Meus ingressos). */
export async function exigirParticipante(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | void> {
  return exigirPapel("participant", req, reply);
}
