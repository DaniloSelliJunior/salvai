import { describe, expect, it } from "vitest";
import { inlineContentDisposition } from "../../src/http/content-disposition";

describe("inlineContentDisposition", () => {
  it("keeps a plain ASCII name as is", () => {
    expect(inlineContentDisposition("plano.pdf")).toBe(
      `inline; filename="plano.pdf"; filename*=UTF-8''plano.pdf`,
    );
  });

  it("encodes accents in filename* and approximates them in filename", () => {
    expect(inlineContentDisposition("Cálculo – lista 1.pdf")).toBe(
      `inline; filename="Calculo _ lista 1.pdf"; ` +
        `filename*=UTF-8''C%C3%A1lculo%20%E2%80%93%20lista%201.pdf`,
    );
  });

  it("decodes back to the original name", () => {
    const name = "Programação (P1) * revisão's.pdf";
    const header = inlineContentDisposition(name);
    const encoded = header.split("filename*=UTF-8''")[1];
    expect(encoded).not.toMatch(/['()* ]/);
    expect(decodeURIComponent(encoded)).toBe(name);
  });

  it("never breaks the quoted fallback", () => {
    expect(inlineContentDisposition('a"b\\c.pdf')).toContain(`filename="a_b_c.pdf"`);
  });

  it("produces only ASCII, as HTTP headers require", () => {
    const header = inlineContentDisposition("日本語 ação 🎓.pdf");
    expect(header).toMatch(/^[\x20-\x7e]+$/);
    expect(() => new Headers({ "content-disposition": header })).not.toThrow();
  });
});
