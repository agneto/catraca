// Configuração lida do ambiente, num só lugar.

export interface Config {
  port: number;
  databaseUrl: string;
}

function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variável de ambiente ${nome} não definida`);
  return valor;
}

export function carregarConfig(): Config {
  return {
    port: Number(process.env.PORT ?? 3000),
    databaseUrl: obrigatoria("DATABASE_URL"),
  };
}
