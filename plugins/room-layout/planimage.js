// @ts-check
// Draws a plan (plan.js) as a PNG data URL for the panel: three times the size it shows, for a sharp picture, and
// smaller when that is over the panel's 256 KB or 2048 px. Null where there is no OffscreenCanvas or it fails.

/** The plan's strokes: walls solid, half walls dotted, invisible walls dashed, a window thin and blue, a gap red. */
const STROKE = {
  wall: { color: "#1c1c1c", width: 3, dash: [] },
  window: { color: "#3a7bd5", width: 2, dash: [] },
  half: { color: "#1c1c1c", width: 2.5, dash: [0.1, 4.5], cap: "round" },
  invisible: { color: "#6a6a6a", width: 2, dash: [9, 5] },
  gap: { color: "#d03030", width: 1.5, dash: [4, 3] },
};
const FILL = { base: "#ecd3a5", wall: "#cfdcee", tall: "#d9c8e6" };

/** @param {import("./plan.js").Plan} plan @returns {Promise<string | null>} */
export async function drawPlan(plan) {
  if (typeof OffscreenCanvas === "undefined") return null;
  for (const scale of [3, 2, 1]) {
    try {
      const k = Math.min(scale, 2040 / Math.max(plan.width, plan.height));
      const canvas = new OffscreenCanvas(Math.ceil(plan.width * k), Math.ceil(plan.height * k));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.scale(k, k);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, plan.width, plan.height);
      if (plan.marks) ctx.globalAlpha=0.55;
      for (const f of plan.fills) {
        ctx.beginPath();
        f.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.fillStyle = FILL[f.kind];
        ctx.fill();
        ctx.strokeStyle = "#8a7a60";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      for (const l of plan.lines) {
        const s = STROKE[l.style];
        ctx.setLineDash(s.dash);
        ctx.lineCap = "cap" in s ? "round" : "butt";
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(l.a[0], l.a[1]);
        ctx.lineTo(l.b[0], l.b[1]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.textAlign = "center";
      ctx.fillStyle = "#1a1a1a";
      for (const t of plan.texts) {
        ctx.font = `${t.bold ? "bold " : ""}${t.size}px sans-serif`;
        ctx.fillText(t.text, t.x, t.y);
      }
      if (plan.marks) { ctx.globalAlpha=1; inspection(ctx,plan); }
      const blob = await canvas.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const src = `data:image/png;base64,${btoa(bin)}`;
      if (src.length > 250_000 && scale > 1) continue;
      return src;
    } catch {
      return null;
    }
  }
  return null;
}

/** @param {OffscreenCanvasRenderingContext2D} ctx @param {import("./plan.js").Plan} plan */
function inspection(ctx,{width,height,marks}) {
  if (!marks) return;
  const ink="#a52c16", blue="#07578d";
  /** @param {import("./room.js").V2[]} poly @param {boolean} other */
  function outline(poly,other) {
    if (!poly.length) return;
    ctx.beginPath();
    poly.forEach(([x,y],i)=>i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    if (poly.length>2) {
      ctx.closePath();
      ctx.fillStyle=other ? "#216eb94a" : "#ef653789";
      ctx.fill();
    }
    ctx.setLineDash([]);
    ctx.lineWidth=poly.length>2 ? 4 : 6;
    ctx.strokeStyle="#ffffff";
    ctx.stroke();
    ctx.lineWidth-=2;
    ctx.strokeStyle=other ? blue : ink;
    if (other) ctx.setLineDash([5,2]);
    ctx.stroke();
  }
  ctx.save();
  ctx.lineJoin="round";
  for (const poly of marks.shapes) outline(poly,false);
  for (const poly of marks.against) outline(poly,true);
  ctx.restore();
  if (!marks.elevation) return;
  const {cab,hole}=marks.elevation;
  const x0=Math.min(cab[0],hole[0]), x1=Math.max(cab[1],hole[1]);
  const z0=Math.min(cab[2],hole[2]), z1=Math.max(cab[3],hole[3]);
  const k=Math.min((width-32)/(x1-x0),84/(z1-z0));
  const left=(width-k*(x1-x0))/2;
  const bottom=height-11;
  const X=(/** @type {number} */ x)=>left+k*(x-x0);
  const Z=(/** @type {number} */ z)=>bottom-k*(z-z0);
  ctx.fillStyle="#f2f5f7";
  ctx.fillRect(0,height-136,width,136);
  ctx.font="bold 10px sans-serif";
  ctx.fillStyle="#253540";
  ctx.fillText("FRONT VIEW",width/2,height-120);
  ctx.font="10px sans-serif";
  ctx.fillStyle=ink;
  ctx.fillText("Solid · cabinet",width/4,height-105);
  ctx.fillStyle=blue;
  ctx.fillText("Dashed · opening",width*3/4,height-105);
  /** @param {number[]} bounds @returns {import("./room.js").V2[]} */
  const rect=([a,b,c,d])=>[[X(a),Z(c)],[X(a),Z(d)],[X(b),Z(d)],[X(b),Z(c)]];
  outline(rect(cab),false);
  outline(rect(hole),true);
  const a=X(Math.max(cab[0],hole[0])), b=X(Math.min(cab[1],hole[1]));
  const top=Z(Math.min(cab[3],hole[3])), low=Z(Math.max(cab[2],hole[2]));
  if (b>a && low>top) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(a,top,b-a,low-top);
    ctx.clip();
    ctx.setLineDash([]);
    ctx.strokeStyle=ink;
    ctx.lineWidth=1.5;
    for (let x=a-(low-top);x<b;x+=5) {
      ctx.beginPath();
      ctx.moveTo(x,low);
      ctx.lineTo(x+low-top,top);
      ctx.stroke();
    }
    ctx.restore();
  }
}
