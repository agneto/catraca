// HTML renderizado no servidor, com escape automático de tudo que é interpolado.
// Para inserir HTML já confiável (por exemplo, o de outro template), use bruto().

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export class Html {
  constructor(readonly valor: string) {}
  toString(): string {
    return this.valor;
  }
}

export type Interpolavel = string | number | boolean | null | undefined | Html | Interpolavel[];

export function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

/** Marca um texto como HTML confiável: não será escapado. */
export function bruto(valor: string): Html {
  return new Html(valor);
}

function renderizar(valor: Interpolavel): string {
  if (valor === null || valor === undefined || valor === false) return "";
  if (valor instanceof Html) return valor.valor;
  if (Array.isArray(valor)) return valor.map(renderizar).join("");
  return escapar(String(valor));
}

/** Template tag: html`<p>${texto}</p>` escapa `texto`. */
export function html(partes: TemplateStringsArray, ...valores: Interpolavel[]): Html {
  let saida = partes[0] ?? "";
  valores.forEach((valor, i) => {
    saida += renderizar(valor) + (partes[i + 1] ?? "");
  });
  return new Html(saida);
}
