// Validação dos dados do evento (R01).
import { lerDataHoraLocal } from "../shared/datas.js";
import { lerReais } from "../shared/dinheiro.js";
import type { Formulario } from "../shared/formulario.js";
import type { DadosDoEvento } from "./repositorio.js";

export interface ErrosDoEvento {
  nome?: string;
  local?: string;
  inicio?: string;
  lotacao?: string;
  preco?: string;
  geral?: string;
}

export type ResultadoDaValidacao = { ok: true; dados: DadosDoEvento } | { ok: false; erros: ErrosDoEvento };

export function validarEvento(form: Formulario, agora: Date): ResultadoDaValidacao {
  const erros: ErrosDoEvento = {};
  const nome = form.nome ?? "";
  const local = form.local ?? "";
  if (!nome) erros.nome = "Informe o nome do evento";
  else if (nome.length > 120) erros.nome = "O nome pode ter até 120 caracteres";
  if (!local) erros.local = "Informe o local";
  else if (local.length > 160) erros.local = "O local pode ter até 160 caracteres";

  const inicio = lerDataHoraLocal(form.inicio ?? "");
  if (!inicio) erros.inicio = "Informe a data e a hora de início";
  else if (inicio.getTime() <= agora.getTime()) erros.inicio = "A data de início precisa estar no futuro";

  const textoLotacao = form.lotacao ?? "";
  const lotacao = /^\d+$/.test(textoLotacao) ? Number(textoLotacao) : NaN;
  if (!Number.isSafeInteger(lotacao) || lotacao < 1) erros.lotacao = "A lotação deve ser um número inteiro de pelo menos 1";
  else if (lotacao > 100_000) erros.lotacao = "A lotação pode ser de até 100.000";

  const precoCentavos = lerReais(form.preco ?? "");
  if (precoCentavos === null) erros.preco = "Informe o preço em reais, por exemplo 100,00";
  else if (precoCentavos <= 0) erros.preco = "O preço deve ser maior que zero";
  else if (precoCentavos > 100_000_00) erros.preco = "O preço pode ser de até R$ 100.000,00";

  if (Object.keys(erros).length > 0 || !inicio || precoCentavos === null) return { ok: false, erros };
  return { ok: true, dados: { nome, local, inicio, lotacao, precoCentavos } };
}
