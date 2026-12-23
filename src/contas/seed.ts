// Seed idempotente (P01.4): dois organizadores e um participante.
// Pode rodar quantas vezes for preciso; as credenciais abaixo estão no README.
import type { Db } from "../shared/db.js";
import { gravarUsuarioPorEmail } from "./repositorio.js";
import { gerarHashDeSenha } from "./senha.js";
import type { Papel } from "./tipos.js";

export interface ContaDaSeed {
  nome: string;
  email: string;
  senha: string;
  papel: Papel;
}

export const CONTAS_DA_SEED: readonly ContaDaSeed[] = [
  { nome: "Ana Organizadora", email: "organizadora.a@catraca.dev", senha: "catraca-org-a", papel: "organizer" },
  { nome: "Bruno Organizador", email: "organizador.b@catraca.dev", senha: "catraca-org-b", papel: "organizer" },
  { nome: "Paula Participante", email: "participante@catraca.dev", senha: "catraca-participante", papel: "participant" },
];

export async function aplicarSeed(db: Db): Promise<void> {
  for (const conta of CONTAS_DA_SEED) {
    await gravarUsuarioPorEmail(db, {
      nome: conta.nome,
      email: conta.email,
      senhaHash: await gerarHashDeSenha(conta.senha),
      papel: conta.papel,
    });
  }
}
