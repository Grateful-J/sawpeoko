// The page a phone opens for a scanned label (docs/HOME-ASSISTANT.md): read in one hand at the bench, so the pictures come
// first (where the piece ends up, then each step that uses it), a line or two under each, and the rest folded away. The
// pictures are numbers the app sent (src/plans/phonePictures.ts), drawn here: nothing sent is ever used as markup, and
// there are no scripts.

/** @typedef {import("./parts.mjs").Part} Part */
/** @typedef {import("./parts.mjs").Step} Step */
/** @typedef {import("./parts.mjs").Book} Book */
/** @typedef {import("./parts.mjs").Cabinet} Cabinet */
/** @typedef {import("./parts.mjs").Guide} Guide */
/** @typedef {import("./parts.mjs").Report} Report */

/** The sheet a picture is drawn on (phonePictures.ts, PIC_W and PIC_H). */
export const PIC_W = 680;
export const PIC_H = 600;
/** One shape of a picture: a letter for how it is drawn (the style below), then an outline of moves, lines and numbers only. */
export const SHAPE = /^[a-o]M[MLlhvz\d -]{3,8000}$/;

/** The bench's words for a piece, each with the sign on its button. */
export const CONDITIONS = /** @type {const} */ ({ Open: "○", Complete: "✓", Broken: "✕", "Needs re-pass": "↻" });

/** @param {string} s */
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `*{box-sizing:border-box}
body{margin:0;font:17px/1.35 system-ui,sans-serif;background:#f4f1ea;color:#182d2d}
main{max-width:34rem;margin:0 auto;padding:.7rem 1rem 1.2rem;overflow-wrap:anywhere}
h1{font-size:clamp(1.3rem,7.5vw,1.9rem);margin:0;line-height:1.1;letter-spacing:-.03em}
h2,h3{font-size:1rem;margin:.7rem 0 .2rem}
p{margin:.2rem 0}
small{color:#5b574f}
a:focus-visible,summary:focus-visible,button:focus-visible,.rail:focus-visible{outline:3px solid #724310;outline-offset:2px}
.stamp{display:flex;justify-content:space-between;gap:.5rem;font-size:.78rem;color:#5b574f;margin-bottom:.5rem}
.hold{margin:0 0 .7rem;background:#882f18;color:#fff;font-weight:700;padding:.65rem;border-radius:.5rem}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:.6rem}
.tag{font-size:1.3rem;font-weight:800;background:#173d3e;color:#fff;border-radius:.5rem;padding:.3rem .65rem;white-space:nowrap}
.sub{display:flex;flex-wrap:wrap;gap:.2rem .6rem;margin:.3rem 0 0;color:#4f5d59;font-weight:600;font-size:.95rem}
.sub span{margin:0}.where{color:#10575a}.none{font-weight:400}
.condition{margin:.6rem 0 0;background:#d8ece6;padding:.45rem .6rem;border-radius:.5rem}
.bad{background:#f3d3ca}
.rail{display:flex;gap:.6rem;overflow-x:auto;scroll-snap-type:x mandatory;margin:.7rem -1rem;padding:0 1rem}
figure{margin:0;background:#fff;border:1px solid #d3ddd6;border-radius:.75rem;padding:.5rem .6rem .7rem}
.rail figure{flex:0 0 88%;scroll-snap-align:center}
.rail figure:only-child{flex-basis:100%}
figcaption b{display:block;font-size:1.08rem;line-height:1.2}
.n{display:flex;align-items:center;gap:.5rem;color:#10575a;font-weight:700;font-size:.82rem}
progress{flex:1;height:.35rem;border:0;border-radius:1rem;background:#dfe7e1;accent-color:#10575a}
progress::-webkit-progress-bar{background:#dfe7e1;border-radius:1rem}
progress::-webkit-progress-value{background:#10575a;border-radius:1rem}
progress::-moz-progress-bar{background:#10575a;border-radius:1rem}
.chips{display:flex;flex-wrap:wrap;gap:.3rem;margin:.4rem 0 0}
.chips *{border:1.5px solid #8d908b;border-radius:.4rem;padding:.05rem .4rem;font-size:.9rem;font-weight:650;color:inherit;text-decoration:none}
.chips .me{background:#173d3e;border-color:#173d3e;color:#fff}
.chips a{border-color:#10575a;color:#10575a;min-height:44px;display:inline-flex;align-items:center;padding:.2rem .7rem}
svg{width:100%;display:block}
.pic path{stroke-linejoin:round;stroke:#6e6e6e;stroke-width:.7;fill-rule:evenodd}
.pic .a{fill:#f8f8f6}.pic .b{fill:#e8e8e5}.pic .c,.pic .d{fill:#d6d6d2}
.pic .e,.pic .f,.pic .g{stroke:#191919;stroke-width:1.1}
.pic .e{fill:#ffe2aa}.pic .f{fill:#facd82}.pic .g,.pic .h{fill:#ecb662}
.pic .d,.pic .h,.pic .k,.pic .l{stroke:none}.pic .l{fill:#191919}.pic .m{fill:none;stroke:#191919;stroke-width:3}.pic .n{fill:#fff}.pic .o{fill:#facd82;stroke:#facd82}
.pic .i,.pic .j{fill:none;stroke:#be3723;stroke-width:3}.pic .j{stroke-width:7}.pic .k{fill:#be3723}
.over{opacity:.82}
.mark rect{fill:#fff;stroke:#191919;stroke-width:1.5}.mark text{font:700 30px system-ui,sans-serif;text-anchor:middle}
.mine rect{fill:#173d3e;stroke:#173d3e}.mine text{fill:#fff}.wrong rect{fill:#882f18;stroke:#882f18}.wrong text{fill:#fff}
form{margin:.7rem 0 0}
.st{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
button{min-height:50px;font:650 1rem system-ui,sans-serif;border-radius:.55rem;border:1.5px solid #8d908b;background:#fff;color:#182d2d;width:100%}
button[aria-current]{border:0;color:#fff;background:#173d3e}
button.Complete[aria-current]{background:#1d6b3a}button.Broken[aria-current]{background:#882f18}button.Needs[aria-current]{background:#8a5a00}
.go{background:#10575a;color:#fff;border:0}
.vh{position:absolute;width:1px;height:1px;min-height:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%)}
input{width:100%;min-height:46px;font:inherit;border:1px solid #8d908b;border-radius:.5rem;padding:.4rem;margin:.3rem 0 .5rem;background:#fff;color:inherit}
details{background:#fff;border:1px solid #d3ddd6;border-radius:.6rem;margin:.5rem 0 0;padding:0 .7rem;scroll-margin-top:.6rem}
summary{font-weight:650;color:#10575a;cursor:pointer;min-height:46px;display:flex;align-items:center}
summary::before{content:"›";font-size:1.4rem;width:1.1rem;line-height:1}details[open]>summary::before{content:"⌄"}
details[open]{padding-bottom:.6rem}details:target{padding-bottom:.6rem}details:target::details-content{content-visibility:visible;block-size:auto}
details details{border-color:#e4e9e5}
.all{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
.all figure{padding:.3rem .4rem .5rem;font-size:.85rem;line-height:1.25}.all b{font-size:.95rem}
.all .mark{transform-box:fill-box;transform-origin:center;transform:scale(1.5)}
.all .this{border:3px solid #173d3e}
dl{display:grid;grid-template-columns:minmax(0,36%) minmax(0,1fr);gap:.3rem .9rem;margin:.3rem 0 .7rem}
dt{color:#5b574f}dd{margin:0;font-weight:600}
ul,ol{padding-left:1.3rem;margin:.2rem 0}li{margin:.15rem 0}
.yes{list-style:"✓ "}.no{color:#882f18;font-weight:700}.key{font-size:.92rem;margin-top:.4rem}
.names{display:flex;flex-wrap:wrap;gap:.15rem .8rem;font-size:.92rem}.names b{display:inline;font-size:inherit}
footer{margin-top:1rem;color:#5b574f;font-size:.8rem}`;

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

/** A picture's shapes. @param {string[] | undefined} pic */
const shapes = (pic) => (pic ?? []).map(s => `<path class="${s[0]}" d="${s.slice(1)}"/>`).join("");

/** A label on a picture, kept inside it; the piece in the hand's own is dark, and one that shows
 * what not to do red. @param {number} x @param {number} y @param {string} label @param {boolean} mine @param {boolean} [wrong] */
function mark(x, y, label, mine, wrong = false) {
  const w = Math.max(44, label.length * 17 + 18);
  const cx = Math.min(Math.max(x, w / 2 + 2), PIC_W - w / 2 - 2);
  const cy = Math.min(Math.max(y, 22), PIC_H - 22);
  return `<g class="mark${mine ? " mine" : wrong ? " wrong" : ""}"><rect x="${cx - w / 2}" y="${cy - 20}" width="${w}" height="40" rx="8"/><text x="${cx}" y="${cy + 11}">${esc(label)}</text></g>`;
}

/** @param {string} inner @param {string} says */
const picture = (inner, says) => `<svg class="pic" viewBox="0 0 ${PIC_W} ${PIC_H}" role="img" aria-label="${esc(says)}">${inner}</svg>`;

/** A step's picture with its labels; "" when none was sent. @param {Step} s @param {string[][]} pics @param {string | undefined} tag */
function stepPicture(s, pics, tag) {
  const pic = s.pic === undefined ? undefined : pics[s.pic];
  if (!pic) return "";
  const labels = (s.marks ?? []).map(([x, y, t]) => mark(x, y, t, tag !== undefined && t.split(", ").includes(tag)));
  return picture(shapes(pic) + labels.join(""), s.title);
}

/** Steps drawn once for several drawers carry no label in the picture: theirs stand under it. @param {Step} s @param {string | undefined} tag */
const stepTags = (s, tag) => s.pic !== undefined && !s.marks?.length && s.tags.length > 1 && s.tags.length <= 12
  ? `<p class="chips">${s.tags.map(t => `<span${t === tag ? ' class="me"' : ""}>${esc(t)}</span>`).join("")}</p>` : "";

/** A button to each guide, further down the card. @param {Guide[]} guides */
const guideLinks = (guides) => guides.length ? `<p class="chips">${guides.map(g => `<a href="#guide-${g.id}">${esc(g.title)}</a>`).join("")}</p>` : "";

/** @param {string} name @param {string[]} items @param {"ul" | "ol"} list @param {string} [look] */
const listHtml = (name, items, list, look) => items.length ? `<h3>${name}</h3><${list}${look ? ` class="${look}"` : ""}>${items.map(x => `<li>${esc(x)}</li>`).join("")}</${list}>` : "";

/** A list folded under its name, like "About it". @param {string} name @param {string[]} items */
const foldHtml = (name, items) => items.length ? `<details><summary>${name}</summary><ul>${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : "";

/** A guide's drawing. @param {NonNullable<Guide["drawing"]>} d @param {string} title */
const drawingSvg = (d, title) => picture(shapes(d.pic) + d.marks.map(([x, y, t]) => mark(x, y, t, false, d.wrong.includes(Number(t)))).join(""), title);

/** What its numbers are; the ones that show what not to do in red. @param {NonNullable<Guide["drawing"]>} d */
const keyHtml = (d) => `<ol class="key">${d.key.map((k, i) => `<li${d.wrong.includes(i + 1) ? ' class="no"' : ""}>${esc(k)}</li>`).join("")}</ol>`;

/** The same in one run of short names, under a picture: each line up to its first stop, the warnings whole.
 * @param {NonNullable<Guide["drawing"]>} d */
const namesHtml = (d) => `<p class="names">${d.key.map((k, i) => d.wrong.includes(i + 1) ? `<span class="no"><b>${i + 1}</b> ${esc(k)}</span>` : `<span><b>${i + 1}</b> ${esc(k.split(/[:,]/)[0])}</span>`).join(" ")}</p>`;

/** The drawing first, then what to do and what right looks like; what it is and who says so, folded. @param {Guide} g */
const guideHtml = (g) => `<details id="guide-${g.id}"><summary>${esc(g.title)}</summary>` +
  (g.drawing ? drawingSvg(g.drawing, g.title) + keyHtml(g.drawing) : "") +
  listHtml("Do", g.steps, "ol") + listHtml("Right when", g.right, "ul", "yes") + foldHtml("Have ready", [...g.tools, ...g.screws].filter(x => x !== "None")) +
  `<details><summary>About it</summary><p>${esc(g.what)}</p><p><small>Who says so: ${esc(g.source)}</small></p></details></details>`;

/**
 * A cabinet on a part's card: where the part ends up, the steps that use it, then every step and the hardware, folded.
 * @param {Book} book @param {Cabinet} cab @param {string[][]} pics @param {string | undefined} tag @param {string | undefined} size
 */
function assemblyHtml(book, cab, pics, tag, size) {
  const place = tag === undefined ? undefined : cab.places?.find(q => q.tags.includes(tag));
  const whole = cab.whole === undefined ? undefined : pics[cab.whole];
  const guides = cab.guides.flatMap(id => book.guides.filter(g => g.id === id));
  const figures = [];
  if (place && whole && pics[place.pic]) {
    const [x, y] = place.at;
    figures.push(`<figure id="where">${picture(`${shapes(whole)}<g class="over">${shapes(pics[place.pic])}</g>${mark(x, y, place.tags.join(", "), true)}`, `${place.name} in ${cab.cab}`)}` +
      `<figcaption><span class="n">Where it goes</span>${size ? `<b>${esc(size)}</b>` : ""}</figcaption></figure>`);
  }
  const trim = place?.trim;
  if (trim && pics[trim.pic]) {
    const [first, ...more] = trim.says;
    figures.push(`<figure id="trim">${picture(shapes(pics[trim.pic]) + trim.marks.map(([x, y, t]) => mark(x, y, t, false)).join(""), `${trim.says.join(". ")}: ${place.name}`)}` +
      `<figcaption><span class="n">Edges and faces</span><b>${esc(first ?? "")}</b>${more.map(m => `<p>${esc(m)}</p>`).join("")}</figcaption></figure>`);
  }
  const fit = place?.fit;
  if (fit && pics[fit.pic]) {
    const how = fit.guides.flatMap(id => guides.filter(g => g.id === id));
    figures.push(`<figure id="fit">${picture(shapes(pics[fit.pic]) + fit.marks.map(([x, y, t]) => mark(x, y, t, false)).join(""), `${fit.says} on ${place.name}`)}` +
      `<figcaption><span class="n">Goes on it</span><b>${esc(fit.says)}</b>${guideLinks(how)}</figcaption></figure>`);
  }
  const count = cab.steps.length;
  const mine = cab.steps.map((s, i) => ({ s, i })).filter(({ s }) => tag !== undefined && s.tags.includes(tag));
  // Hardware nothing is drilled for has no place on the piece to show: its guide's own drawing says how it lies. It goes on
  // the glued box, so it stands after the steps that build it and before the first that names a guide (the drawers going in).
  const bare = guides.filter(g => place?.how?.includes(g.id));
  const lies = bare.flatMap(g => g.drawing ? [`<figure id="how-${g.id}">${drawingSvg(g.drawing, g.title)}<figcaption><span class="n">Goes on it</span><b>${esc(g.title)}</b>` +
    `${namesHtml(g.drawing)}<p class="chips"><a href="#guide-${g.id}">How</a></p></figcaption></figure>`] : []);
  const near = guides.filter(g => fit?.guides.includes(g.id) || bare.includes(g) || mine.some(({ s }) => s.guides?.includes(g.id)));
  const rest = guides.filter(g => !near.includes(g));
  for (const { s, i } of mine) {
    const how = near.filter(g => s.guides?.includes(g.id));
    if (how.length) figures.push(...lies.splice(0));
    figures.push(`<figure id="step-${i + 1}">${stepPicture(s, pics, tag)}<figcaption><span class="n">Step ${i + 1} of ${count}<progress value="${i + 1}" max="${count}"></progress></span>` +
      `<b>${esc(s.title)}</b><p>${esc(s.text)}</p>${stepTags(s, tag)}` +
      `${guideLinks(how)}</figcaption></figure>`);
  }
  figures.push(...lies);
  const rail = figures.length ? `<section class="rail" tabindex="0" aria-label="Where it goes and its steps, swipe sideways">${figures.join("")}</section>` : "";
  const overview = mine.length ? "" : "<p>No step names this piece. Match it to the assembly sheet.</p>";
  const all = cab.steps.map((s, i) => `<figure${mine.some(m => m.i === i) ? ' class="this"' : ""}>${stepPicture(s, pics, tag)}<figcaption><b>${i + 1} · ${esc(s.title)}</b>${esc(s.text)}${stepTags(s, tag)}</figcaption></figure>`);
  return {
    rail: rail + overview,
    folds: `<details id="assembly"${mine.length ? "" : " open"}><summary>All ${count} steps · ${esc(cab.cab)}</summary><div class="all">${all.join("")}</div></details>` +
      near.map(guideHtml).join("") +
      (rest.length ? `<details id="hardware"><summary>${near.length ? "Other hardware" : "Hardware"} · ${rest.length}</summary>${rest.map(guideHtml).join("")}</details>` : ""),
    name: place?.name,
    sized: !!size && figures[0]?.includes('id="where"'),
  };
}

/** Where the piece lay on its sheet. @param {Part} p */
function sheetHtml(p) {
  if (!p.map) return "";
  const { w, h, x, y, pw, ph } = p.map;
  // Older sends could include a rectangle extending outside the sheet.
  // Keep the label readable but never present a clipped placement.
  const s = 200 / Math.max(w, h);
  const f = (/** @type {number} */ n) => (n * s).toFixed(1);
  return !Number.isFinite(s) || pw <= 0 || ph <= 0 || x + pw > w || y + ph > h
    ? "<p>Check placement on the saved sheet.</p>"
    : `<svg viewBox="-2 -2 ${(w * s + 4).toFixed(1)} ${(h * s + 22).toFixed(1)}" role="img" aria-label="Where it was on the sheet">` +
    `<rect x="0" y="0" width="${f(w)}" height="${f(h)}" fill="#fff" stroke="#1d1d1b"/>` +
    `<rect x="${f(x)}" y="${f(y)}" width="${f(pw)}" height="${f(ph)}" fill="#ecb662" stroke="#1d1d1b"/>` +
    `<text x="0" y="${(h * s + 16).toFixed(1)}" font-size="12">On the sheet</text></svg>`;
}

/** One tap saves: each button is a status. Enter in the note keeps the status there is. @param {Part & { sent: string; report?: Report }} p @param {string} panelForm */
function statusHtml(p, panelForm) {
  const now = p.report?.state ?? "Open";
  return `<form method="post" id="report">${panelForm ? '<input type="hidden" name="form" value="' + esc(panelForm) + '">' : ""}<input type="hidden" name="sent" value="${esc(p.sent)}"><input type="hidden" name="version" value="${esc(p.report?.version ?? "")}">` +
    `<button class="vh" name="state" value="${esc(now)}" tabindex="-1" aria-hidden="true">Keep</button>` +
    `<div class="st">${Object.entries(CONDITIONS).map(([state, sign]) => `<button class="${state.split(" ")[0]}" name="state" value="${state}"${p.report && state === now ? ' aria-current="true"' : ""}>${sign} ${state}</button>`).join("")}</div>` +
    `<details${p.report?.note ? " open" : ""}><summary>Note</summary><input name="note" maxlength="200" value="${esc(p.report?.note ?? "")}" aria-label="Note for the shop" placeholder="What needs attention?"><button class="go" name="state" value="${esc(now)}">Save note</button></details></form>`;
}

const PAIR = `<form method="post"><label>Pair for this job<input name="code" type="text" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" required autocomplete="one-time-code" placeholder="8-digit sidebar code"></label><button class="go">Pair phone</button></form>`;
const HOW_TO_PAIR = `<details><summary>Report this piece</summary><p>At the computer: <b>Shop Mode › Parts &amp; labels › Phone reports › Phone updates › Pair a phone</b>. Then reload this card and enter the code.</p></details>`;

/**
 * A part's card. `pics`: its cabinet's pictures; without them the steps are words, as older sends are.
 * @param {Part & { sent: string; book?: Book; report?: Report; pics?: string[][] }} p
 * @param {string} [mode]
 * @param {string} [panelForm]
 * @param {boolean} [pairHint] the network port's card for a browser that is not paired: one folded line on where the code comes from
 */
export function cardHtml(p, mode = "", panelForm = "", pairHint = false) {
  const report = p.report;
  const problem = report?.state === "Broken" || report?.state === "Needs re-pass";
  const held = heldForReview(p) || problem;
  const editable = mode === "edit" && ["Planned", "Confirmed"].includes(p.state ?? "");
  const cab = cabinetFor(p);
  const assembly = !held && p.book && cab ? assemblyHtml(p.book, cab, p.pics ?? [], p.tag, p.size) : null;
  const rows = /** @type {[string, string | undefined][]} */ ([
    ["Size", p.size],
    ["Stock", p.stock],
    ["Face up", p.face],
    ["Band", p.band],
    ["Grain on sheet", p.grain],
    ["Hardware bag", p.bag],
    ["Label", p.ref],
    ["Part ID", p.role],
  ]).filter(([, v]) => v);
  const stamp = `<div class="stamp"><span>Cut · ${esc(p.state || "Check status")}</span><time datetime="${esc(p.sent)}">Sent ${esc(p.sent.slice(0, 16).replace("T", " "))} UTC</time><span>${panelForm ? "Home Assistant" : mode === "edit" ? "Paired" : "Read only"}</span></div>`;
  const warning = held ? '<p class="hold">Set this piece aside. Check it before using it.</p>' : "";
  const where = p.rack ? `<span class="where">Rack ${esc(p.rack)}</span>` : `<span class="where none">No rack saved</span>`;
  const label = p.tag || p.ref;
  const identity = `<div class="top"><h1>${esc(assembly?.name ?? p.name)}</h1>${label ? `<span class="tag">${p.tag ? "#" : ""}${esc(label)}</span>` : ""}</div>` +
    `<p class="sub">${p.cab ? `<span>${esc(p.cab)}</span>` : ""}${where}</p>`;
  const result = report ? `<p class="condition${problem ? " bad" : ""}"><b>${CONDITIONS[/** @type {keyof typeof CONDITIONS} */ (report.state)] ?? ""} Bench · ${esc(report.state)}</b> <small>${esc(report.at.slice(0, 16).replace("T", " "))} UTC</small></p>` : "";
  const help = !assembly && !held ? "<p>No steps sent for this piece. Use the assembly sheet.</p>" : "";
  const form = mode === "pair" ? PAIR : editable ? statusHtml(p, panelForm) : pairHint && mode === "" ? HOW_TO_PAIR : "";
  const size = `<details${assembly ? "" : " open"}><summary>${p.size && !assembly?.sized ? `Size · ${esc(p.size)}` : "Label and sheet"}</summary><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(/** @type {string} */ (v))}</dd>`).join("")}</dl>${held ? "" : sheetHtml(p)}</details>`;
  return page(`${assembly?.name ?? p.name} · ${p.cab || p.role}`, stamp + warning + identity + result + (assembly?.rail ?? help) + form + size + (assembly?.folds ?? "") +
    `<footer>A snapshot. After changes, send again from Shop Mode.</footer>`);
}

/** The card for a label this box has not been sent. */
export function missingHtml() {
  return page("Not on this box · Sawpeoko",
    `<h1>Not on this box yet</h1><p>In Home Assistant: <b>Sawpeoko › Shop Mode › Parts &amp; labels</b>.</p><p>Test or refresh the phone link, then scan again.</p>`);
}
