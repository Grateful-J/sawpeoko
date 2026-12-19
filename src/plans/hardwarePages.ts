// The hardware guide on paper (hardwareGuide.ts): one page a guide, its words on the left and its drawing on the right,
// the source at the foot. A guide whose words run over goes on to a continuation page; nothing is ever smaller than MIN_PT.
import type { GuideId, HardwareGuide } from "./hardwareGuide";
import { guideDrawing } from "./guideDrawings";
import { BOTTOM, framed, TOP, WIDTH } from "./pageframe";
import { GRAY, MARGIN, text, wrap, type Page } from "./shapes";

export const GUIDE_HEAD = "Hardware guide";

const TEXT_W_DRAWN = 410;
const DRAW_X = MARGIN + 430;
const DRAW_W = WIDTH - 430;
const LEAD_WHAT = 13;
const SIZE_WHAT = 10;
const SIZE = 9;
const LEAD = 11.5;
const SIZE_SRC = 7.5;
const LEAD_SRC = 9.5;
const INDENT = 14;

/** The pages, and the index (0-based, in `pages`) of each guide's first page. */
export function hardwarePages(guides: readonly HardwareGuide[], title: string, now: Date): { pages: Page[]; first: Map<GuideId, number> } {
  const pages: Page[] = [];
  const first = new Map<GuideId, number>();
  const n = guides.length;

  guides.forEach((g, k) => {
    const sub = `${k + 1} of ${n} in the hardware guide, in the order the hardware goes in. Who says so is at the foot of the page.`;
    const w = g.drawing ? TEXT_W_DRAWN : WIDTH;
    const source = wrap(`Who says so: ${g.source}`, SIZE_SRC, w);
    const srcH = source.length * LEAD_SRC;
    const limit = BOTTOM - srcH - 8;

    let page = framed(title, `${GUIDE_HEAD} · ${g.title}`, sub, now);
    first.set(g.id, pages.length);
    pages.push(page);

    const putSource = (p: Page) =>
      source.forEach((line, i) =>
        p.shapes.push(text(MARGIN, BOTTOM - srcH + i * LEAD_SRC + SIZE_SRC, line, { size: SIZE_SRC, rgb: GRAY, tag: "guide-source" })),
      );

    if (g.drawing) {
      page.shapes.push(...guideDrawing(g.drawing, { x: DRAW_X, y: TOP, w: DRAW_W, h: BOTTOM - 40 - TOP }));
    }

    let y = TOP + 12;
    for (const line of wrap(g.what, SIZE_WHAT, w)) {
      page.shapes.push(text(MARGIN, y, line, { size: SIZE_WHAT, tag: "guide-what" }));
      y += LEAD_WHAT;
    }
    y += 6;

    const sections: [string, string[]][] = [
      ["Tools", g.tools],
      ["Screws", g.screws],
      ["Steps", g.steps],
      ["Right when", g.right],
    ];
    /** The rest on a new page, under the section's head (" (continued)" when the section began on the page before). */
    const turn = (head: string, more: boolean) => {
      putSource(page);
      page = framed(title, `${GUIDE_HEAD} · ${g.title} (continued)`, sub, now);
      pages.push(page);
      y = TOP + 12;
      page.shapes.push(text(MARGIN, y, more ? `${head} (continued)` : head, { size: SIZE, bold: true, rgb: GRAY, tag: "guide-head" }));
      y += LEAD + 2;
    };
    for (const [head, items] of sections) {
      if (!items.length) continue;
      // A head never stands alone at the foot of a page: it goes over with its first item.
      if (y + LEAD + 2 + wrap(items[0], SIZE, w - INDENT).length * LEAD > limit) turn(head, false);
      else {
        page.shapes.push(text(MARGIN, y, head, { size: SIZE, bold: true, rgb: GRAY, tag: "guide-head" }));
        y += LEAD + 2;
      }
      const isSteps = head === "Steps";
      const tag = isSteps ? "guide-step" : "guide-line";
      items.forEach((item, i) => {
        const prefix = isSteps ? `${i + 1}. ` : "- ";
        const lines = wrap(item, SIZE, w - INDENT);
        if (y + lines.length * LEAD > limit) turn(head, true);
        lines.forEach((line, j) => {
          if (j === 0) page.shapes.push(text(MARGIN, y, prefix, { size: SIZE, tag }));
          page.shapes.push(text(MARGIN + INDENT, y, line, { size: SIZE, tag }));
          y += LEAD;
        });
        y += 2;
      });
      y += 6;
    }
    putSource(page);
  });

  return { pages, first };
}
