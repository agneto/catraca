// Hash de senha com scrypt (sem dependência nativa).
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (senha: string, sal: Buffer, tamanho: number) => Promise<Buffer>;
const TAMANHO_DA_CHAVE = 64;

export async function gerarHashDeSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const chave = await scryptAsync(senha, sal, TAMANHO_DA_CHAVE);
  return `scrypt$${sal.toString("hex")}$${chave.toString("hex")}`;
}

export async function conferirSenha(senha: string, hash: string): Promise<boolean> {
  const [algoritmo, salHex, chaveHex] = hash.split("$");
  if (algoritmo !== "scrypt" || !salHex || !chaveHex) return false;
  const esperada = Buffer.from(chaveHex, "hex");
  const obtida = await scryptAsync(senha, Buffer.from(salHex, "hex"), esperada.length);
  return obtida.length === esperada.length && timingSafeEqual(obtida, esperada);
}
