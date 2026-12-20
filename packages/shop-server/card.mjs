// The page a phone opens for a scanned label (docs/HOME-ASSISTANT.md): a part's card, or that this box has none.
/** @typedef {import("./parts.mjs").Part} Part */
/** @typedef {import("./parts.mjs").Book} Book */
/** @typedef {import("./parts.mjs").Cabinet} Cabinet */
/** @typedef {import("./parts.mjs").Guide} Guide */
/** @typedef {import("./parts.mjs").Report} Report */

/** The sheet a picture is drawn on (phonePictures.ts, PIC_W and PIC_H). */
export const PIC_W = 680;
export const PIC_H = 600;
/** One shape of a picture: a letter for how it is drawn (the style below), then an outline of moves, lines and numbers only. */
export const SHAPE = /^[a-k]M[MLlhvz\d -]{3,8000}$/;

/** The bench's words for a piece, each with the sign on its button. */
export const CONDITIONS = /** @type {const} */ ({ Open: "○", Complete: "✓", Broken: "✕", "Needs re-pass": "↻" });

/** @param {string} s */
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `body{margin:0;font:17px/1.4 system-ui,sans-serif;background:#f4f1ea;color:#1d1d1b}
main{max-width:34rem;margin:0 auto;padding:1rem;overflow-wrap:anywhere}
.stamp{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;margin-bottom:.6rem;font-size:.83rem;color:#4f4d47}
.stamp strong{font-size:1rem;color:#183b3d}
.hold{margin:0 0 .8rem;background:#882f18;color:white;font-weight:700;padding:.65rem;border-radius:.4rem}
nav{display:flex;gap:.45rem;flex-wrap:wrap;margin:.7rem 0 1rem}
nav a,.back{box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;padding:.3rem .75rem;background:#10575a;color:white;border-radius:.4rem;font-weight:650;text-decoration:none}
a:focus-visible,summary:focus-visible{outline:3px solid #724310;outline-offset:2px}
:target{scroll-margin-top:.8rem}
.ref{margin:.3rem 0;color:#184949;font-weight:650}
footer{margin-top:1.2rem;border-top:1px solid #aaa;padding:.8rem 0}
footer small{display:block;margin:.7rem 0}
.where{display:inline-block;font-size:1rem;font-weight:700;background:#19383d;color:#fff;padding:.6rem .8rem;border-radius:.4rem;margin:0 0 .8rem}
.where.none{background:transparent;color:#5b574f;padding:0;font-weight:400}
h1{font-size:clamp(1.3rem,7.5vw,2.1rem);margin:.2rem 0 0;letter-spacing:.02em}
h2{font-size:1.3rem;margin:0 0 .8rem;font-weight:600}
dl{display:grid;grid-template-columns:minmax(0,36%) minmax(0,1fr);gap:.3rem .9rem;margin:0 0 1rem}
dt{color:#5b574f}dd{margin:0;font-weight:600}
svg{width:100%;max-width:20rem;display:block}
small{color:#5b574f}
.sec{font-size:1.2rem;margin:1.4rem 0 .5rem;border-top:2px solid #1d1d1b;padding-top:.6rem}
ol.steps{padding-left:1.4rem}
ol.steps li{margin:0 0 .6rem}
li.this{background:#ffe8b0;border-radius:.3rem;padding:.3rem .4rem}
.mark{font-weight:700;color:#8a5a00}
details{margin:0 0 .6rem;background:#fff;border-radius:.4rem;padding:.4rem .6rem}
summary{font-weight:600;cursor:pointer;padding:.5rem 0}
form{background:white;padding:.85rem;border:1px solid #d7d4cc;border-radius:.55rem;margin:.6rem 0 1rem}
form label,form small{display:block}
form input,form select,form button{box-sizing:border-box;width:100%;min-height:46px;font:inherit;color:inherit;background:white;border:1px solid #8d908b;padding:.4rem;border-radius:.4rem;margin:.2rem 0 .6rem}
form button{background:#10575a;color:white;font-weight:650;border:0;margin-bottom:.3rem}
.condition{background:#d8ece6;padding:.6rem;border-radius:.4rem}
header,.identity{display:flex;justify-content:space-between;gap:.4rem;align-items:center;flex-wrap:wrap}
header{margin:-1rem -1rem .7rem;padding:.85rem 1rem;background:#173d3e;color:white}
header span{font-size:.86rem}
.identity h2,.identity .where{margin:0;color:#10575a;font-size:.9rem;font-weight:700}
.identity h2{text-transform:uppercase;letter-spacing:.06em}
.identity .where{background:#dfede7;padding:.3rem .55rem}
.identity .none{background:none}
h1{color:#182d2d;line-height:1.12;letter-spacing:-.03em}
.ref{font-size:.92rem;margin:.35rem 0 .8rem}
details{border:1px solid #d3ddd6;border-radius:.7rem}
summary{color:#10575a}
details p{margin:.3rem 0 .6rem}
#report{padding:.8rem 0 0;border:0;border-top:1px solid #d3ddd6;background:none;border-radius:0}
#report label{font-size:.95rem;font-weight:600}
#report input,#report select{font-size:1.05rem;font-weight:400}
#report button{background:#173d3e}
#report small{margin-bottom:.6rem}
h3{font-size:1rem;margin:.6rem 0 .2rem}`;

/** @param {string} title @param {string} body */
const page = (title, body) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head><body><main id="card">${body}</main></body></html>`;

/** @param {Part} p */
const heldForReview = (p) => !!p.state && !["Planned", "Confirmed"].includes(p.state);

/**
 * The cabinet a part's card shows: require one unambiguous cabinet and no contradictory label.
 * @param {Part & { book?: Book }} p
 * @returns {Cabinet | undefined}
 */
export function cabinetFor(p) {
  const book = p.book;
  if (!book || heldForReview(p)) return undefined;
  const named = book.cabinets.filter(c => c.cab === p.cab);
  if (named.length !== 1) return undefined;
  const tag = p.tag;
  if (tag && book.cabinets.some(c => c !== named[0] && c.steps.some(s => s.tags.includes(tag)))) return undefined;
  return named[0];
}

/** @param {string} name @param {string[]} items @param {"ul" | "ol"} list */
const listHtml = (name, items, list) => items.length ? `<h3>${name}</h3><${list}>${items.map(x => `<li>${esc(x)}</li>`).join("")}</${list}>` : "";

/** @param {Guide} g */
const guideHtml = (g) => `<details><summary>${esc(g.title)}</summary><p>${esc(g.what)}</p>` +
  listHtml("Tools", g.tools, "ul") + listHtml("Screws", g.screws, "ul") + listHtml("Steps", g.steps, "ol") + listHtml("Right when", g.right, "ul") +
  `<p><small>Who says so: ${esc(g.source)}</small></p></details>`;

/**
 * A cabinet's steps, with the step(s) that use this part marked, then its hardware guides.
 * @param {Book} book @param {Cabinet} cab @param {string | undefined} tag
 */
function assemblyHtml(book, cab, tag) {
  const links = [];
  /** @type {string[]} */
  const matches = [];
  const steps = cab.steps.map((s, index) => {
    const here = tag !== undefined && s.tags.includes(tag);
    const head = `<b>${esc(s.title)}</b> ${esc(s.text)}`;
    if (!here) return `<li>${head}</li>`;
    const id = links.length ? "step-" + (index + 1) : "this";
    matches.push(`<details class="instruction"${links.length ? "" : " open"}><summary>Step ${index + 1} · ${esc(s.title)}</summary><p>${esc(s.text)}</p></details>`);
    links.push(`<a href="#${id}">Step ${index + 1}</a>`);
    return `<li class="this" id="${id}">${head}<br><span class="mark">This part goes in here.</span></li>`;
  });
  const overview = links.length ? "" : "<p>Cabinet overview only. Match this piece to the assembly sheet.</p>";
  if (!links.length) links.push('<a href="#assembly">Cabinet steps</a>');
  const found = cab.guides.flatMap(id => book.guides.filter(g => g.id === id));
  if (found.length) links.push('<a href="#hardware">Hardware</a>');
  const hardware = found.length ? `<h2 class="sec" id="hardware">Hardware</h2>${found.map(guideHtml).join("")}` : "";
  return {
    instructions: matches.join(""),
    links: overview + `<nav aria-label="On this card">${links.join("")}</nav>`,
    body: `<h2 class="sec" id="assembly">Assembly · ${esc(cab.cab)}</h2><ol class="steps">${steps.join("")}</ol>${hardware}`,
  };
}

/**
 * A part's card: where it is first, then what it is.
 * @param {Part & { sent: string; book?: Book; report?: Report }} p
 * @param {string} [mode]
 */
export function cardHtml(p, mode = "") {
  const rows = /** @type {[string, string | undefined][]} */ ([
    ["Part ID", p.role],
    ["Size", p.size],
    ["Stock", p.stock],
    ["Face up", p.face],
    ["Band", p.band],
    ["Grain on sheet", p.grain],
    ["Hardware bag", p.bag],
  ]).filter(([, v]) => v);
  const report = p.report;
  const problem = report?.state === "Broken" || report?.state === "Needs re-pass";
  const held = heldForReview(p) || problem;
  const editable = mode === "edit" && ["Planned","Confirmed"].includes(p.state ?? "");
  const result = report ? `<p class="condition"><b>Bench · ${esc(report.state)}</b> · ${esc(report.at.slice(0,16).replace("T"," "))} UTC</p>` : "";
  const form = mode === "pair" ? `<form method="post"><label>Pair for this job<input name="code" type="text" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" required autocomplete="one-time-code" placeholder="8-digit sidebar code"></label><button>Pair phone</button></form>`
    : editable ? `<form method="post" id="report">
      <input type="hidden" name="sent" value="${esc(p.sent)}"><input type="hidden" name="version" value="${esc(report?.version ?? "")}">
      <label>Bench status<select name="state">${Object.keys(CONDITIONS).map(state=>`<option${state === report?.state ? " selected" : ""}>${state}</option>`).join("")}</select></label>
      <small>Complete means finished and ready for assembly.</small>
      <label>Note for the shop<input name="note" maxlength="200" value="${esc(report?.note ?? "")}" placeholder="Optional · What needs attention?"></label>
      <button>Save status</button><small>Saving leaves cut progress and machine work unchanged.</small></form>` : "";
  let map = "";
  if (p.map && !held) {
    const { w, h, x, y, pw, ph } = p.map;
    // Older sends could include a rectangle extending outside the sheet.
    // Keep the label readable but never present a clipped placement.
    const s = 200 / Math.max(w, h);
    const f = (/** @type {number} */ n) => (n * s).toFixed(1);
    map = !Number.isFinite(s) || pw <= 0 || ph <= 0 || x + pw > w || y + ph > h
      ? "<p>Check placement on the saved sheet.</p>"
      : `<svg viewBox="-2 -2 ${(w * s + 4).toFixed(1)} ${(h * s + 22).toFixed(1)}" role="img" aria-label="Where it was on the sheet">` +
      `<rect x="0" y="0" width="${f(w)}" height="${f(h)}" fill="#fff" stroke="#1d1d1b"/>` +
      `<rect x="${f(x)}" y="${f(y)}" width="${f(pw)}" height="${f(ph)}" fill="#1d1d1b"/>` +
      `<text x="0" y="${(h * s + 16).toFixed(1)}" font-size="12">Sheet placement</text></svg>`;
  }
  const where = p.rack ? `<p class="where">Rack ${esc(p.rack)}</p>` : `<p class="where none">No rack saved</p>`;
  const cab = cabinetFor(p);
  const assembly = !held && p.book && cab ? assemblyHtml(p.book, cab, p.tag) : null;
  const status = esc(p.state || "Check status");
  const sent = esc(p.sent.slice(0, 16).replace("T", " "));
  const stamp = `<div class="stamp"><strong>Cut · ${status}</strong><time datetime="${esc(p.sent)}">Sent ${sent} UTC</time></div>`;
  const warning = held ? '<p class="hold">Set this piece aside. Check the label and current project before using it.</p>' : "";
  const label = p.ref || (p.tag ? "#" + p.tag : "");
  const ref = label ? `<p class="ref">${esc(label)}</p>` : "";
  const help = !assembly && !held ? "<p>No matching steps sent. Check the signed-in project and assembly sheet.</p>" : "";
  const name = esc(p.name);
  const cabinet = p.cab ? `<h2>${esc(p.cab)}</h2>` : "";
  const head = `<header><b>Sawpeoko</b><span>${mode === "edit" ? "Paired" : "Read only"}</span></header>`;
  const identity = `<div class="identity">${cabinet}${where}</div><h1>${name}</h1>${ref}${result}`;
  const data = `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(/** @type {string} */ (v))}</dd>`).join("")}</dl>${map}`;
  const links = assembly?.links ?? help;
  const content = editable
    ? (assembly?.instructions || links) + `<details><summary>Dimensions &amp; part ID</summary>${data}</details>` + form +
      (assembly?.instructions ? links : "")
    : links + form + data;
  return page(`${p.name} · ${p.cab || p.role}`, head + stamp + warning + identity + content + (assembly?.body ?? "") +
    `<footer><a class="back" href="#card">Back to label</a>${editable && assembly ? ' <a class="back" href="#report">Update status</a>' : ""}<small>${editable ? "Instructions are a snapshot." : "Read-only snapshot."} After changes, send again from Shop Mode and reload this card.</small></footer>`);
}

/** The card for a label this box has not been sent. */
export function missingHtml() {
  return page("Not on this box · Sawpeoko",
    `<p class="where none">Not on this box yet</p><p>Open Sawpeoko from Home Assistant's sidebar, then <b>Shop Mode › Parts &amp; labels</b> for this batch. Test or refresh the phone link and scan again.</p>`);
}
