// "Navegador" de teste: guarda cookies entre requisições feitas com app.inject.
import type { FastifyInstance, LightMyRequestResponse } from "fastify";

export class Navegador {
  private readonly cookies = new Map<string, string>();

  constructor(private readonly app: FastifyInstance) {}

  private cabecalhoDeCookies(): Record<string, string> {
    if (this.cookies.size === 0) return {};
    return { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") };
  }

  private guardar(res: LightMyRequestResponse): LightMyRequestResponse {
    for (const c of res.cookies) {
      const expirado = c.maxAge === 0 || (c.expires instanceof Date && c.expires.getTime() <= Date.now());
      if (expirado || c.value === "") this.cookies.delete(c.name);
      else this.cookies.set(c.name, c.value);
    }
    return res;
  }

  async get(url: string): Promise<LightMyRequestResponse> {
    return this.guardar(await this.app.inject({ method: "GET", url, headers: this.cabecalhoDeCookies() }));
  }

  async post(url: string, formulario: Record<string, string> = {}): Promise<LightMyRequestResponse> {
    return this.guardar(
      await this.app.inject({
        method: "POST",
        url,
        headers: { ...this.cabecalhoDeCookies(), "content-type": "application/x-www-form-urlencoded" },
        payload: new URLSearchParams(formulario).toString(),
      }),
    );
  }

  /** Cookie atual (ou undefined), para testes que inspecionam a sessão. */
  cookie(nome: string): string | undefined {
    return this.cookies.get(nome);
  }

  definirCookie(nome: string, valor: string): void {
    this.cookies.set(nome, valor);
  }
}

export const SEED = {
  organizadorA: { email: "organizadora.a@catraca.dev", senha: "catraca-org-a", nome: "Ana Organizadora" },
  organizadorB: { email: "organizador.b@catraca.dev", senha: "catraca-org-b", nome: "Bruno Organizador" },
  participante: { email: "participante@catraca.dev", senha: "catraca-participante", nome: "Paula Participante" },
} as const;

/** Abre um navegador já logado com uma conta. */
export async function logado(app: FastifyInstance, conta: { email: string; senha: string }): Promise<Navegador> {
  const nav = new Navegador(app);
  const res = await nav.post("/entrar", { email: conta.email, senha: conta.senha });
  if (res.statusCode !== 303) throw new Error(`login falhou para ${conta.email}: ${res.statusCode}`);
  return nav;
}
