// Auxiliares para criar e publicar eventos pela interface do organizador.
import { expect } from "vitest";
import { paraValorDeInput } from "../../src/shared/datas.js";
import type { Navegador } from "./navegador.js";

/** "AAAA-MM-DDTHH:MM" em São Paulo, `dias` à frente, no horário pedido. */
export function dataFutura(dias = 30, hora = "21:00"): string {
  const base = paraValorDeInput(new Date(Date.now() + dias * 24 * 60 * 60 * 1000));
  return `${base.slice(0, 10)}T${hora}`;
}

export function dataPassada(dias = 1): string {
  return paraValorDeInput(new Date(Date.now() - dias * 24 * 60 * 60 * 1000));
}

export interface DadosDeEventoNoFormulario {
  nome: string;
  local: string;
  inicio: string;
  lotacao: string;
  preco: string;
}

export function dadosDeEvento(extra: Partial<DadosDeEventoNoFormulario> = {}): DadosDeEventoNoFormulario {
  return { nome: "Jazz no Porão", local: "Bar do Porão", inicio: dataFutura(), lotacao: "2", preco: "100,00", ...extra };
}

/** Cria pela interface e devolve o id do evento. */
export async function criarEventoPelaInterface(nav: Navegador, extra: Partial<DadosDeEventoNoFormulario> = {}): Promise<string> {
  const res = await nav.post("/organizador/eventos", { ...dadosDeEvento(extra) });
  expect(res.statusCode, res.body).toBe(303);
  const id = /\/organizador\/eventos\/(evt_[a-z2-7]+)/.exec(String(res.headers.location))?.[1];
  if (!id) throw new Error(`id não encontrado em ${res.headers.location}`);
  return id;
}

export async function publicarPelaInterface(nav: Navegador, id: string): Promise<void> {
  const res = await nav.post(`/organizador/eventos/${id}/publicar`);
  expect(res.statusCode, res.body).toBe(303);
}

export async function criarEPublicar(nav: Navegador, extra: Partial<DadosDeEventoNoFormulario> = {}): Promise<string> {
  const id = await criarEventoPelaInterface(nav, extra);
  await publicarPelaInterface(nav, id);
  return id;
}
