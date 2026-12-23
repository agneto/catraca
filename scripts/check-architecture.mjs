#!/usr/bin/env node
// Gate de arquitetura: regras do projeto que o compilador não vê.
//  1. Cada módulo de feature só importa os módulos de que depende no PRD (seção 8).
//  2. process.env só é lido em src/shared/config.ts.
//  3. Nenhum arquivo de src/ ou tests/ passa de 400 linhas.
// Sem dependências: roda com o Node do container dos gates ou do host.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Módulo de src/ → módulos que ele pode importar. Espelha o grafo do PRD:
// F01 contas, F02 eventos, F03 vendas, F04 parceiros, F05 portaria, F06 cancelamento.
// "shared" é infraestrutura comum; app.ts e server.ts são o ponto de composição.
const PERMITIDOS = {
  shared: [],
  contas: ["shared"],
  eventos: ["shared", "contas"],
  vendas: ["shared", "contas", "eventos"],
  parceiros: ["shared", "eventos", "vendas"],
  portaria: ["shared", "contas", "eventos", "vendas"],
  cancelamento: ["shared", "contas", "eventos", "vendas", "parceiros", "portaria"],
};
const RAIZ_DE_COMPOSICAO = new Set(["app.ts", "server.ts"]);
const LIMITE_DE_LINHAS = 400;

function arquivos(pasta) {
  let lista = [];
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) lista = lista.concat(arquivos(caminho));
    else if (caminho.endsWith(".ts")) lista.push(caminho);
  }
  return lista;
}

const erros = [];
const src = join(raiz, "src");

for (const arquivo of arquivos(src)) {
  const rel = relative(src, arquivo);
  const partes = rel.split(sep);
  const texto = readFileSync(arquivo, "utf8");

  if (texto.includes("process.env") && rel !== join("shared", "config.ts")) {
    erros.push(`${rel}: process.env só pode ser lido em src/shared/config.ts`);
  }

  if (partes.length === 1) {
    if (!RAIZ_DE_COMPOSICAO.has(rel)) erros.push(`${rel}: arquivo solto em src/; coloque-o num módulo`);
    continue;
  }
  const modulo = partes[0];
  const permitidos = PERMITIDOS[modulo];
  if (!permitidos) {
    erros.push(`${rel}: módulo "${modulo}" não está no mapa de dependências (scripts/check-architecture.mjs)`);
    continue;
  }
  for (const [, alvo] of texto.matchAll(/from\s+["'](\.{1,2}\/[^"']+)["']/g)) {
    const destino = relative(src, resolve(dirname(arquivo), alvo)).split(sep);
    if (destino[0] === "..") continue;
    const moduloDestino = destino.length === 1 ? destino[0].replace(/\.js$/, "") : destino[0];
    if (moduloDestino === modulo) continue;
    if (RAIZ_DE_COMPOSICAO.has(`${moduloDestino}.ts`)) {
      erros.push(`${rel}: módulos não importam o ponto de composição (${alvo})`);
    } else if (!permitidos.includes(moduloDestino)) {
      erros.push(`${rel}: "${modulo}" não pode importar "${moduloDestino}" (${alvo}); veja PRD seção 8`);
    }
  }
}

for (const pasta of ["src", "tests"]) {
  for (const arquivo of arquivos(join(raiz, pasta))) {
    const linhas = readFileSync(arquivo, "utf8").split("\n").length;
    if (linhas > LIMITE_DE_LINHAS) erros.push(`${relative(raiz, arquivo)}: ${linhas} linhas (limite ${LIMITE_DE_LINHAS})`);
  }
}

if (erros.length > 0) {
  console.error(`Gate de arquitetura: ${erros.length} problema(s)`);
  for (const e of erros) console.error(`  - ${e}`);
  process.exit(1);
}
console.log("Gate de arquitetura: OK");
