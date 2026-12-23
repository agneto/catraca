import { describe, expect, it } from "vitest";
import { formatarReais, lerReais, paraValorDeCampo } from "../../src/shared/dinheiro.js";

describe("dinheiro", () => {
  it.each([
    ["100", 10000],
    ["100,00", 10000],
    ["150.5", 15050],
    ["R$ 1.234,56", 123456],
    ["0,01", 1],
    ["0", 0],
  ])("lê %s como %i centavos", (texto, centavos) => {
    expect(lerReais(texto)).toBe(centavos);
  });

  it.each(["", "abc", "1,234", "-5", "10,999", "1.23.4"])("rejeita %s", (texto) => {
    expect(lerReais(texto)).toBeNull();
  });

  it("formata em reais", () => {
    expect(formatarReais(35000)).toBe("R$ 350,00");
    expect(formatarReais(0)).toBe("R$ 0,00");
    expect(formatarReais(123456)).toBe("R$ 1.234,56");
    expect(paraValorDeCampo(15050)).toBe("150,50");
  });
});
