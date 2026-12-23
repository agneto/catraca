// Tipos da conta de usuário (P01.1).
import type { PapelNaPagina } from "../shared/layout.js";

export type Papel = PapelNaPagina;

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
}
