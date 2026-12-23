// Sessão por cookie (P01.1): toda requisição chega com request.usuario preenchido
// (ou null, para visitante).
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Db } from "../shared/db.js";
import { hashDeToken, novoToken } from "../shared/ids.js";
import { apagarSessao, buscarUsuarioDaSessao, criarSessao } from "./repositorio.js";
import type { Usuario } from "./tipos.js";

declare module "fastify" {
  interface FastifyRequest {
    usuario: Usuario | null;
  }
}

export const COOKIE_SESSAO = "catraca_sessao";
const DURACAO_MS = 7 * 24 * 60 * 60 * 1000;

export function registrarSessao(app: FastifyInstance, db: Db): void {
  app.decorateRequest("usuario", null);
  app.addHook("onRequest", async (req) => {
    const token = req.cookies[COOKIE_SESSAO];
    req.usuario = token ? await buscarUsuarioDaSessao(db, hashDeToken(token)) : null;
  });
}

export async function abrirSessao(db: Db, reply: FastifyReply, usuarioId: string, cookieSeguro: boolean): Promise<void> {
  const token = novoToken();
  const expiraEm = new Date(Date.now() + DURACAO_MS);
  await criarSessao(db, usuarioId, hashDeToken(token), expiraEm);
  reply.setCookie(COOKIE_SESSAO, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSeguro,
    expires: expiraEm,
  });
}

export async function encerrarSessao(db: Db, req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = req.cookies[COOKIE_SESSAO];
  if (token) await apagarSessao(db, hashDeToken(token));
  reply.clearCookie(COOKIE_SESSAO, { path: "/" });
}
