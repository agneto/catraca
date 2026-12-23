import { describe, expect, it } from "vitest";
import { formatarDataHora, lerDataHoraLocal, paraIsoComFuso, paraValorDeInput } from "../../src/shared/datas.js";

describe("datas em São Paulo (UTC−3)", () => {
  it("lê o horário local e grava o instante certo", () => {
    const d = lerDataHoraLocal("2027-01-30T21:00")!;
    expect(d.toISOString()).toBe("2027-01-31T00:00:00.000Z");
    expect(paraValorDeInput(d)).toBe("2027-01-30T21:00");
    expect(formatarDataHora(d)).toBe("30/01/2027 21:00");
    expect(paraIsoComFuso(d)).toBe("2027-01-30T21:00:00-03:00");
  });

  it("rejeita formatos e datas inexistentes", () => {
    expect(lerDataHoraLocal("30/01/2027 21:00")).toBeNull();
    expect(lerDataHoraLocal("2027-02-31T10:00")).toBeNull();
    expect(lerDataHoraLocal("")).toBeNull();
  });
});
