// Configuração lida do ambiente, num só lugar (único arquivo que lê process.env).

export interface Config {
  port: number;
  databaseUrl: string;
  /** Cookie de sessão só por HTTPS. Falso no ambiente local (http://localhost). */
  cookieSeguro: boolean;
  /** Multiplica o atraso do gateway simulado. 1 no modo padrão; só os testes usam menos. */
  escalaDoGateway: number;
  /** Chave da API de parceiros (cabeçalho X-Api-Key). */
  chaveDoParceiro: string;
}

function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variável de ambiente ${nome} não definida`);
  return valor;
}

function lerEscala(texto: string | undefined): number {
  if (texto === undefined || texto === "") return 1;
  const escala = Number(texto);
  if (!Number.isFinite(escala) || escala <= 0 || escala > 1) {
    throw new Error("GATEWAY_DELAY_SCALE deve ser um número maior que 0 e no máximo 1");
  }
  return escala;
}

export function carregarConfig(): Config {
  return {
    port: Number(process.env.PORT ?? 3000),
    databaseUrl: obrigatoria("DATABASE_URL"),
    cookieSeguro: process.env.COOKIE_SECURE === "true",
    escalaDoGateway: lerEscala(process.env.GATEWAY_DELAY_SCALE),
    chaveDoParceiro: obrigatoria("PARTNER_API_KEY"),
  };
}
