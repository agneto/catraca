// SQL de usuários e sessões.
import type { Db } from "../shared/db.js";
import { novoId } from "../shared/ids.js";
import type { Papel, Usuario } from "./tipos.js";

interface LinhaUsuario {
  id: string;
  name: string;
  email: string;
  role: Papel;
  password_hash: string;
}

const paraUsuario = (l: LinhaUsuario): Usuario => ({ id: l.id, nome: l.name, email: l.email, papel: l.role });

export class EmailJaCadastrado extends Error {}

export interface NovoUsuario {
  nome: string;
  email: string;
  senhaHash: string;
  papel: Papel;
}

export async function criarUsuario(db: Db, novo: NovoUsuario): Promise<Usuario> {
  try {
    const { rows } = await db.query<LinhaUsuario>(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, email, role, password_hash`,
      [novoId("usr"), novo.nome, novo.email, novo.senhaHash, novo.papel],
    );
    return paraUsuario(rows[0]!);
  } catch (erro) {
    if ((erro as { code?: string }).code === "23505") throw new EmailJaCadastrado();
    throw erro;
  }
}

/** Cria ou atualiza pelo e-mail (sem diferenciar maiúsculas). Usado pela seed. */
export async function gravarUsuarioPorEmail(db: Db, novo: NovoUsuario): Promise<Usuario> {
  const { rows } = await db.query<LinhaUsuario>(
    `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (lower(email)) DO UPDATE
       SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role
     RETURNING id, name, email, role, password_hash`,
    [novoId("usr"), novo.nome, novo.email, novo.senhaHash, novo.papel],
  );
  return paraUsuario(rows[0]!);
}

export async function buscarParaLogin(db: Db, email: string): Promise<{ usuario: Usuario; senhaHash: string } | null> {
  const { rows } = await db.query<LinhaUsuario>(
    "SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = lower($1)",
    [email],
  );
  const linha = rows[0];
  return linha ? { usuario: paraUsuario(linha), senhaHash: linha.password_hash } : null;
}

export async function criarSessao(db: Db, usuarioId: string, tokenHash: string, expiraEm: Date): Promise<void> {
  await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [
    tokenHash,
    usuarioId,
    expiraEm,
  ]);
}

export async function buscarUsuarioDaSessao(db: Db, tokenHash: string): Promise<Usuario | null> {
  const { rows } = await db.query<LinhaUsuario>(
    `SELECT u.id, u.name, u.email, u.role, u.password_hash
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  );
  return rows[0] ? paraUsuario(rows[0]) : null;
}

export async function apagarSessao(db: Db, tokenHash: string): Promise<void> {
  await db.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
}
