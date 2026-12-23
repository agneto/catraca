import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAmbiente, type Ambiente } from "./helpers/ambiente.js";

describe("harness", () => {
  let amb: Ambiente;
  beforeAll(async () => {
    amb = await criarAmbiente();
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it("GET /health responde ok com o banco acessível", async () => {
    const res = await amb.app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("migrações são idempotentes", async () => {
    const { migrar } = await import("../src/shared/db.js");
    expect(await migrar(amb.db)).toEqual([]);
  });
});
