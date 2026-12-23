// Auxiliares dos testes do cancelamento (F06).
import { expect } from "vitest";
import type { Navegador } from "./navegador.js";

export const MENSAGEM_SO_PUBLICADOS = "Só eventos publicados podem ser cancelados";

/** Cancela pela interface do dono e confere o redirecionamento para a página de gestão. */
export async function cancelarPelaInterface(nav: Navegador, eventoId: string): Promise<void> {
  const res = await nav.post(`/organizador/eventos/${eventoId}/cancelar`);
  expect(res.statusCode, res.body).toBe(303);
  expect(res.headers.location).toBe(`/organizador/eventos/${eventoId}`);
}

/** O HTML da seção de cancelamento (ou "" se ela não estiver na página). */
export function secaoDeCancelamento(corpo: string): string {
  return /<section[^>]*id="cancelamento"[\s\S]*?<\/section>/.exec(corpo)?.[0] ?? "";
}
