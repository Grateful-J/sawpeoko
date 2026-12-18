import { useState } from "react";
import { SHAPEOKO_5_PRO_4X4 } from "../cam/data";
import type { LogSheet } from "./record";

// Compare the blank, never infer clearance for a tool, clamp, or boot from travel.
export function allowance(sheet: LogSheet, x: string, y: string, inches: boolean) {
  const mm = (v: string) => /^\d*\.?\d+$/.test(v.trim()) ? Number(v) * (inches ? 25.4 : 1) : 0;
  const a = mm(x), b = mm(y);
  if (!(a > 0 && b > 0)) return "Enter both measured limits.";
  if (a > SHAPEOKO_5_PRO_4X4.travelX.value || b > SHAPEOKO_5_PRO_4X4.travelY.value)
    return "Check your units. A limit exceeds published 4 × 4 travel.";
  const dx = a - sheet.size[2]/100, dy = b - sheet.size[1]/100;
  if (Math.min(dx,dy) < -1e-9) return "Stop. Blank exceeds " + [dx < -1e-9 && "X",dy < -1e-9 && "Y"].filter(Boolean).join(" and ") + ". Check Stock and re-export.";
  return "Blank margins · X " + dx.toFixed(2) + " mm · Y " + dy.toFixed(2) + " mm";
}

export function Registration({sheet}: {sheet:LogSheet}) {
  const [inches, units] = useState(true);
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const message = allowance(sheet,x,y,inches);
  const c2d = sheet.file?.toLowerCase().endsWith(".c2d");
  return <fieldset><legend>Front-left corner square · Shapeoko 5 Pro 4 × 4</legend>
    <p>Measure usable X to the right and Y to the rear from your actual stock corner, allowing for obstructions.</p>
    <div className="shop-fields">
      <label>X <input inputMode="decimal" value={x} onChange={e=>setX(e.target.value)} /></label>
      <label>Y <input inputMode="decimal" value={y} onChange={e=>setY(e.target.value)} /></label>
      <select aria-label="Limit units" value={inches?"in":"mm"} onChange={()=>{units(!inches);setX("");setY("");}}><option>in</option><option>mm</option></select>
    </div>
    <p role="status" className={message.startsWith("Blank")?"":"err"}>{message}</p>
    <small>Blank size only. Check full travel, cutter, boot, BitSetter and workholding separately.</small>
    <details><summary>Check the square</summary>
      <p>Compare the straight reference edge with machine motion near and far from the corner. Check the other axis too. Correct any skew before loading. A second guide along the left edge can help repeat that alignment. Keep hold-downs separate.</p>
      <p>Use Test cuts to check the machine and compare diagonals. Recheck after moving stops or changing setup.</p>
    </details>
    <div key={JSON.stringify([x,y,inches])} className="shop-checks">
      {["Square aligned to both axes, sheet flat and seated", "Thickness checked at four points against file", "Face and grain match the job sheet",
        c2d ? "XY at front left, Z at stock top verified" : "CAM origin and Z reference checked",
        "Hold-downs and all moves clear", "Tools and simulation checked"].map(t=><label key={t}><input type="checkbox" /> {t}</label>)}
    </div>
  </fieldset>;
}
