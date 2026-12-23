// Dinheiro em centavos (inteiro). Entrada e exibição em reais, no formato brasileiro.

/** Lê "150", "150,00", "150.5" ou "1.234,56" → centavos; null se não for um valor válido. */
export function lerReais(texto: string): number | null {
  let t = texto.trim().replace(/^R\$\s*/, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, "");
  t = t.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [inteiro = "0", fracao = ""] = t.split(".");
  return Number(inteiro) * 100 + Number(fracao.padEnd(2, "0"));
}

/** 35000 → "R$ 350,00"; 123456 → "R$ 1.234,56". */
export function formatarReais(centavos: number): string {
  const sinal = centavos < 0 ? "-" : "";
  const abs = Math.abs(centavos);
  const inteiro = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const fracao = String(abs % 100).padStart(2, "0");
  return `${sinal}R$ ${inteiro},${fracao}`;
}

/** 15000 → "150,00" (valor para o campo de formulário). */
export function paraValorDeCampo(centavos: number): string {
  return `${Math.floor(centavos / 100)},${String(centavos % 100).padStart(2, "0")}`;
}
