// Leitura de formulários (application/x-www-form-urlencoded) como texto aparado.

export type Formulario = Record<string, string>;

export function lerFormulario(corpo: unknown): Formulario {
  const saida: Formulario = {};
  if (corpo && typeof corpo === "object") {
    for (const [chave, valor] of Object.entries(corpo as Record<string, unknown>)) {
      const texto = Array.isArray(valor) ? valor[0] : valor;
      saida[chave] = typeof texto === "string" ? texto.trim() : "";
    }
  }
  return saida;
}

/** Caminho local seguro para redirecionar (evita redirecionar para outro site). */
export function caminhoLocal(valor: string | undefined, padrao: string): string {
  if (!valor || !valor.startsWith("/") || valor.startsWith("//") || valor.includes("\\")) return padrao;
  return valor;
}
