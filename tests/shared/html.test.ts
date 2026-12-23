import { describe, expect, it } from "vitest";
import { bruto, escapar, html } from "../../src/shared/html.js";
import { caminhoLocal } from "../../src/shared/formulario.js";

describe("html", () => {
  it("escapa os cinco caracteres especiais", () => {
    expect(escapar(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });

  it("interpola com escape, e bruto() não escapa", () => {
    const nome = "<script>alert(1)</script>";
    expect(html`<p>${nome}</p>`.valor).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
    expect(html`<div>${bruto("<b>ok</b>")}</div>`.valor).toBe("<div><b>ok</b></div>");
  });

  it("listas são concatenadas e null, undefined e false somem", () => {
    expect(html`${["a", "<", null, undefined, false, 1]}`.valor).toBe("a&lt;1");
  });
});

describe("caminhoLocal", () => {
  it("aceita só caminhos locais", () => {
    expect(caminhoLocal("/organizador/eventos/1", "/")).toBe("/organizador/eventos/1");
    expect(caminhoLocal("//evil.example", "/")).toBe("/");
    expect(caminhoLocal("https://evil.example", "/")).toBe("/");
    expect(caminhoLocal("/\\evil", "/")).toBe("/");
    expect(caminhoLocal(undefined, "/x")).toBe("/x");
  });
});
