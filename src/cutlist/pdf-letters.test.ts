// The letters a PDF page draws (pdf.ts winAnsi). Found on 2026-12-12: every letter with an accent but é, è, ü, ö and ä came out as
// "?" on cut lists, part labels and plans, though the PDF's font has all of Western Europe's. Widths are Adobe's published
// Helvetica metrics; an accented letter is as wide as the letter under it, which checks the table against the ASCII one.
import { describe, expect, it } from "vitest";
import { pagesToPdf } from "../plans/pdf";
import { newPage, text } from "../plans/shapes";
import { readPdf, textWidth, winAnsi } from "./pdf";

describe("letters in a PDF", () => {
  it("names in Western Europe's languages are drawn as typed", () => {
    for (const s of ["Piñon", "Façade", "Châtaignier à gauche", "Skåp, höger", "Mitjà", "Große Tür", "Œuvre", "Švestka"]) {
      expect(winAnsi(s), s).not.toContain(63);
      expect(winAnsi(s)).toHaveLength([...s].length);
    }
    const page = newPage();
    page.shapes.push(text(40, 40, "Façade en piñon"));
    const read = readPdf(pagesToPdf("Façade", [page])).text.flat().join(" ");
    expect(read).toContain("Façade en piñon");
  });

  it("a letter and its accent typed as two, as macOS writes names, are the one letter", () => {
    expect(winAnsi("pin\u0303on")).toEqual(winAnsi("piñon"));
  });

  it("a minus sign and foot and inch marks are drawn; a letter the font has none for is still ?", () => {
    expect(String.fromCharCode(...winAnsi("−5′ 6″"))).toBe("-5' 6\"");
    expect(winAnsi("Łódź")).toEqual([63, 0xf3, 100, 63]);
  });

  it("an accented letter is as wide as the letter under it, so nothing runs off its cell", () => {
    for (const [c, base] of Object.entries({ ñ: "n", ç: "c", à: "a", å: "a", É: "E", Ñ: "N", Ç: "C", Ü: "U", Ò: "O", ý: "y", š: "s", Ž: "Z" })) expect(textWidth(c, 10), c).toBeCloseTo(textWidth(base, 10), 9);
    // ASCII is as it was.
    expect(textWidth("Left side", 1000)).toBe(556 + 556 + 278 + 278 + 278 + 500 + 222 + 556 + 556);
  });
});
