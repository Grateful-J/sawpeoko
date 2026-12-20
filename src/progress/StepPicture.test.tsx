// Shop Mode's pictures: the phone card's own shapes, drawn by React.
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PIC_H, PIC_W } from "../plans/phonePictures";
import { StepPicture } from "./StepPicture";

describe("StepPicture", () => {
  it("draws each shape by its letter, lays the piece over it, and marks the one in hand and the wrong way", () => {
    render(<StepPicture pic={["aM1 1l2 2 3 3z", "mM5 5L9 9"]} over={["eM0 0l9 0 0 9z"]} marks={[[40, 30, "2a, 2b"], [90, 80, "6"], [50, 50, "3"]]} mine="2b" wrong={[6]} says="Where it goes" />);
    const svg = screen.getByRole("img", { name: "Where it goes" });
    expect(svg.getAttribute("viewBox")).toBe(`0 0 ${PIC_W} ${PIC_H}`);
    expect(svg.querySelector("path.m")?.getAttribute("d")).toBe("M5 5L9 9");
    expect(svg.querySelector(".over path.e")).not.toBeNull();
    expect([...svg.querySelectorAll(".mark")].map((g) => g.getAttribute("class"))).toEqual(["mark mine", "mark wrong", "mark"]);
  });

  it("is nothing for a step that draws nothing", () => {
    const { container } = render(<StepPicture pic={[]} says="Glue" />);
    expect(container.innerHTML).toBe("");
  });

  it("has a colour for every letter the phone card has", () => {
    const card = readFileSync("packages/shop-server/card.mjs", "utf8");
    const app = readFileSync("src/progress/Production.css", "utf8");
    const letters = (css: string, each: RegExp) => [...new Set([...css.matchAll(each)].map((m) => m[1]))].sort().join("");
    expect(letters(app, /\.([a-z])(?=[{,)])/g)).toBe("abcdefghijklmno");
    expect(letters(card, /\.pic \.([a-z])(?=[{,)])/g)).toBe("abcdefghijklmno");
  });
});
