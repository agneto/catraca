// Datas no fuso do produto: America/Sao_Paulo, UTC−3 fixo (sem horário de verão desde 2019).
// O banco guarda timestamptz; a interface e a API mostram o horário local.

const DESLOCAMENTO_MS = -3 * 60 * 60 * 1000;
const SUFIXO_DO_FUSO = "-03:00";

const doisDigitos = (n: number): string => String(n).padStart(2, "0");

function partesLocais(data: Date) {
  const local = new Date(data.getTime() + DESLOCAMENTO_MS);
  return {
    ano: local.getUTCFullYear(),
    mes: doisDigitos(local.getUTCMonth() + 1),
    dia: doisDigitos(local.getUTCDate()),
    hora: doisDigitos(local.getUTCHours()),
    minuto: doisDigitos(local.getUTCMinutes()),
    segundo: doisDigitos(local.getUTCSeconds()),
  };
}

/** Lê "AAAA-MM-DDTHH:MM" (input datetime-local) como horário de São Paulo. */
export function lerDataHoraLocal(texto: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(texto.trim());
  if (!m) return null;
  const [, ano, mes, dia, hora, minuto] = m.map(Number) as [number, number, number, number, number, number];
  const utc = Date.UTC(ano, mes - 1, dia, hora, minuto) - DESLOCAMENTO_MS;
  const data = new Date(utc);
  const p = partesLocais(data);
  // Rejeita datas inexistentes como 31/02 (o Date "rolaria" para março).
  if (p.ano !== ano || Number(p.mes) !== mes || Number(p.dia) !== dia) return null;
  return data;
}

/** Valor para <input type="datetime-local">. */
export function paraValorDeInput(data: Date): string {
  const p = partesLocais(data);
  return `${p.ano}-${p.mes}-${p.dia}T${p.hora}:${p.minuto}`;
}

/** "30/01/2027 21:00". */
export function formatarDataHora(data: Date): string {
  const p = partesLocais(data);
  return `${p.dia}/${p.mes}/${p.ano} ${p.hora}:${p.minuto}`;
}

/** ISO 8601 com fuso, como no contrato da API: "2027-01-30T21:00:00-03:00". */
export function paraIsoComFuso(data: Date): string {
  const p = partesLocais(data);
  return `${p.ano}-${p.mes}-${p.dia}T${p.hora}:${p.minuto}:${p.segundo}${SUFIXO_DO_FUSO}`;
}
