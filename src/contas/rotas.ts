// Rotas de cadastro, login e logout, e as páginas provisórias de / e /organizador.
import type { FastifyInstance } from "fastify";
import type { Db } from "../shared/db.js";
import { caminhoLocal, lerFormulario } from "../shared/formulario.js";
import { pagina } from "../shared/layout.js";
import {
  areaDoOrganizadorProvisoria,
  formularioDeCadastro,
  formularioDeLogin,
  paginaInicialProvisoria,
  type ErrosDeCadastro,
} from "./paginas.js";
import { EmailJaCadastrado, buscarParaLogin, criarUsuario } from "./repositorio.js";
import { conferirSenha, gerarHashDeSenha } from "./senha.js";
import { abrirSessao, encerrarSessao } from "./sessao.js";

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MENSAGEM_LOGIN_INVALIDO = "E-mail ou senha inválidos";

export interface OpcoesDeContas {
  cookieSeguro: boolean;
  /** Se falso, a vitrine (F03) e a lista de eventos (F02) assumem / e /organizador. */
  paginasProvisorias: { inicio: boolean; organizador: boolean };
}

export function validarCadastro(nome: string, email: string, senha: string): ErrosDeCadastro {
  const erros: ErrosDeCadastro = {};
  if (!nome) erros.nome = "Informe o nome";
  if (!EMAIL_VALIDO.test(email)) erros.email = "Informe um e-mail válido";
  if (senha.length < 8) erros.senha = "A senha deve ter pelo menos 8 caracteres";
  return erros;
}

export function registrarRotasDeContas(app: FastifyInstance, db: Db, opcoes: OpcoesDeContas): void {
  app.get("/cadastro", async (req, reply) =>
    reply.type("text/html").send(pagina({ titulo: "Criar conta", usuario: req.usuario, corpo: formularioDeCadastro({}) })),
  );

  app.post("/cadastro", async (req, reply) => {
    const { nome = "", email = "", senha = "" } = lerFormulario(req.body);
    const responder = (status: number, erros: ErrosDeCadastro) =>
      reply
        .code(status)
        .type("text/html")
        .send(pagina({ titulo: "Criar conta", usuario: req.usuario, corpo: formularioDeCadastro({ nome, email }, erros) }));

    const erros = validarCadastro(nome, email, senha);
    if (Object.keys(erros).length > 0) return responder(422, erros);
    try {
      const usuario = await criarUsuario(db, { nome, email, senhaHash: await gerarHashDeSenha(senha), papel: "participant" });
      await abrirSessao(db, reply, usuario.id, opcoes.cookieSeguro);
      return reply.redirect("/", 303);
    } catch (erro) {
      if (erro instanceof EmailJaCadastrado) return responder(409, { email: "Já existe uma conta com este e-mail" });
      throw erro;
    }
  });

  app.get("/entrar", async (req, reply) => {
    const { voltar } = req.query as { voltar?: string };
    return reply
      .type("text/html")
      .send(pagina({ titulo: "Entrar", usuario: req.usuario, corpo: formularioDeLogin({ voltar: caminhoLocal(voltar, "") }) }));
  });

  app.post("/entrar", async (req, reply) => {
    const { email = "", senha = "", voltar } = lerFormulario(req.body);
    const encontrado = email ? await buscarParaLogin(db, email) : null;
    const senhaConfere = encontrado ? await conferirSenha(senha, encontrado.senhaHash) : false;
    if (!encontrado || !senhaConfere) {
      const corpo = formularioDeLogin({ email, voltar: caminhoLocal(voltar, "") }, MENSAGEM_LOGIN_INVALIDO);
      return reply.code(401).type("text/html").send(pagina({ titulo: "Entrar", usuario: null, corpo }));
    }
    await abrirSessao(db, reply, encontrado.usuario.id, opcoes.cookieSeguro);
    const destinoDoPapel = encontrado.usuario.papel === "organizer" ? "/organizador" : "/";
    return reply.redirect(caminhoLocal(voltar, destinoDoPapel), 303);
  });

  app.post("/sair", async (req, reply) => {
    await encerrarSessao(db, req, reply);
    return reply.redirect("/", 303);
  });

  if (opcoes.paginasProvisorias.inicio) {
    app.get("/", async (req, reply) =>
      reply.type("text/html").send(pagina({ titulo: "Início", usuario: req.usuario, corpo: paginaInicialProvisoria() })),
    );
  }
  if (opcoes.paginasProvisorias.organizador) {
    app.get("/organizador", async (req, reply) =>
      reply.type("text/html").send(
        pagina({ titulo: "Área do organizador", usuario: req.usuario, corpo: areaDoOrganizadorProvisoria(req.usuario!.nome) }),
      ),
    );
  }
}
