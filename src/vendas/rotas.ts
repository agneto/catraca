// Rotas da vitrine (/), da compra pelo participante e de "Meus ingressos".
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { exigirParticipante } from "../contas/protecao.js";
import { listarEventosAVenda } from "../eventos/repositorio.js";
import type { Db } from "../shared/db.js";
import { lerFormulario } from "../shared/formulario.js";
import { html, type Html } from "../shared/html.js";
import { pagina } from "../shared/layout.js";
import { comprarIngresso } from "./compra.js";
import type { GatewaySimulado } from "./gateway.js";
import { meusIngressos, vitrine } from "./paginas.js";
import { listarIngressosDoParticipante } from "./repositorio.js";
import { MENSAGEM_CARTAO_INVALIDO, MENSAGEM_ESGOTADO, MENSAGEM_EVENTO_INDISPONIVEL } from "./tipos.js";
import { vagasDosEventos } from "./vagas.js";

export interface DepsDeVendas {
  db: Db;
  gateway: GatewaySimulado;
}

const RESPOSTA_DA_RECUSA = {
  cartao_invalido: { status: 422, mensagem: MENSAGEM_CARTAO_INVALIDO },
  evento_indisponivel: { status: 404, mensagem: MENSAGEM_EVENTO_INDISPONIVEL },
  esgotado: { status: 409, mensagem: MENSAGEM_ESGOTADO },
} as const;

export function registrarRotasDeVendas(app: FastifyInstance, deps: DepsDeVendas): void {
  async function responderVitrine(req: FastifyRequest, reply: FastifyReply, status = 200, mensagem?: Html): Promise<FastifyReply> {
    const eventos = await listarEventosAVenda(deps.db);
    const vagas = await vagasDosEventos(deps.db, eventos);
    const corpo = vitrine(eventos, vagas, req.usuario, mensagem);
    return reply.code(status).type("text/html").send(pagina({ titulo: "Vitrine", usuario: req.usuario, corpo }));
  }

  app.get("/", async (req, reply) => responderVitrine(req, reply));

  app.post<{ Params: { id: string } }>("/eventos/:id/comprar", { preHandler: exigirParticipante }, async (req, reply) => {
    const usuario = req.usuario!;
    const { cartao = "" } = lerFormulario(req.body);
    const resultado = await comprarIngresso(deps.db, deps.gateway, {
      eventoId: req.params.id,
      canal: "storefront",
      compradorId: usuario.id,
      compradorEmail: usuario.email,
      cartao: cartao.replace(/\s+/g, ""),
    });
    if (resultado.ok) return reply.redirect(`/meus-ingressos?compra=${resultado.ingresso.id}`, 303);
    const recusa = RESPOSTA_DA_RECUSA[resultado.motivo];
    return responderVitrine(req, reply, recusa.status, html`<p class="erro"><strong>${recusa.mensagem}</strong></p>`);
  });

  app.get<{ Querystring: { compra?: string } }>("/meus-ingressos", { preHandler: exigirParticipante }, async (req, reply) => {
    const ingressos = await listarIngressosDoParticipante(deps.db, req.usuario!.id);
    const mensagem = req.query.compra
      ? "Compra recebida. O pagamento está em análise; recarregue a página para ver o status."
      : undefined;
    return reply.type("text/html").send(pagina({ titulo: "Meus ingressos", usuario: req.usuario, corpo: meusIngressos(ingressos, mensagem) }));
  });
}
