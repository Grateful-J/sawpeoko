// The table from above, north (the back) at the top. Every box with a cable is dragged where it would go, or moved with the arrow
// keys, and each cable is drawn the way it has to run: whole when it reaches along the frame, dashed when it only reaches cutting
// across, red when it does not reach.
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { BAYS, GEAR, GEAR_IDS, boxOf, gearSize, type Box, type Design, type GearId, type Spot } from "./bench";
import { CABLES, MACHINE } from "./cables";
import { cabinetBox, frac, type Review } from "./review";

const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
/** Small things are drawn last, so a big one never hides them. */
const ORDER = [...GEAR_IDS].sort((a, b) => GEAR[b].size[0] * GEAR[b].size[1] - GEAR[a].size[0] * GEAR[a].size[1]);
export const placeText = (d: Design, id: GearId) => `its middle ${frac(d.gear[id].x)} from the left, ${frac(d.gear[id].y)} back`;

export function PlanView({ d, r, picked, onPick, onMove }: { d: Design; r: Review; picked: GearId; onPick: (id: GearId) => void; onMove: (id: GearId, to: Spot) => void }) {
  const svg = useRef<SVGSVGElement>(null), hold = useRef<{ id: GearId; dx: number; dy: number } | null>(null);
  const f = d.facts, L = r.L, W = f.outer, pad = 6, lo = -f.over - pad, size = W + 2 * (f.over + pad), Y = (y: number) => W - y;
  const at = (e: PointerEvent): Spot | null => {
    const m = svg.current?.getScreenCTM?.();
    if (!m) return null;
    return { x: (e.clientX - m.e) / m.a, y: W - (e.clientY - m.f) / m.d };
  };
  const rect = (b: Box, cls: string, key?: string) => <rect key={key} className={cls} x={b.x0} y={Y(b.y1)} width={Math.max(0, b.x1 - b.x0)} height={Math.max(0, b.y1 - b.y0)} />;
  const line = (p: Spot[]) => p.map((q) => `${q.x.toFixed(2)},${Y(q.y).toFixed(2)}`).join(" ");
  const key = (id: GearId) => (e: KeyboardEvent) => {
    const s = STEP[e.key];
    if (!s) return;
    e.preventDefault();
    const by = e.shiftKey ? 4 : 0.5;
    onMove(id, { x: d.gear[id].x + s[0] * by, y: d.gear[id].y + s[1] * by });
  };
  const x0 = W / 2 - MACHINE.w / 2, s = L.stop;
  return (
    <svg ref={svg} className="kreg-plan" viewBox={`${lo} ${lo} ${size} ${size}`} role="group" aria-label="The table from above, its back at the top" data-testid="kreg-plan">
      {rect({ x0: -f.over, x1: W + f.over, y0: -f.over, y1: W + f.over }, "kp-top")}
      {rect({ x0: L.leg, x1: W - L.leg, y0: L.leg, y1: W - L.leg }, "kp-shelf")}
      {L.studs.map((x, i) => rect({ x0: x, x1: x + f.stud, y0: 0, y1: f.block }, "kp-stud", `s${i}`))}
      {rect({ x0: L.leg, x1: W - L.leg, y0: f.block, y1: f.block + f.stud }, "kp-stud")}
      {BAYS.map((id) => {
        const c = r.cabs[id];
        if (!c) return null;
        const b = cabinetBox(d, L, id);
        return (
          <g key={id}>
            {rect(b, c.error ? "kp-cab bad" : "kp-cab")}
            <text className="kp-small" x={(b.x0 + b.x1) / 2} y={Y((b.y0 + b.y1) / 2 + 2)}>{id} cabinet</text>
          </g>
        );
      })}
      {rect({ x0, x1: x0 + MACHINE.w, y0: f.machineFront, y1: f.machineFront + MACHINE.d }, "kp-machine")}
      {[[0, 0], [W - L.leg, 0], [0, W - L.leg], [W - L.leg, W - L.leg]].map(([x, y], i) => rect({ x0: x, x1: x + L.leg, y0: y, y1: y + L.leg }, "kp-leg", `l${i}`))}
      <text className="kp-side" x={W / 2} y={lo + 3}>Back (north)</text>
      <text className="kp-side" x={W / 2} y={lo + size - 1}>Front, where you stand</text>
      <g aria-hidden="true">
        {r.reach.map((q) => (
          <polyline key={q.id} className={`kp-cable ${q.state}`} points={line(q.path)}>
            <title>{CABLES[q.id].label}</title>
          </polyline>
        ))}
      </g>
      {ORDER.map((id) => {
        const b = boxOf(d.gear[id], gearSize(d, id)), wide = b.x1 - b.x0, right = d.gear[id].x > W / 2;
        // What is on the front or back face is named outside the table, the rest beside its box.
        const top = GEAR[id].on === "top", face = GEAR[id].on !== "face" ? 0 : d.gear[id].y < 6 ? -1 : d.gear[id].y > W - 6 ? 1 : 0;
        const bad = r.reach.some((q) => q.state === "short" && !CABLES[q.id].buy && (CABLES[q.id].a === id || CABLES[q.id].b === id));
        return (
          <g
            key={id}
            className={`kp-gear ${id}${picked === id ? " on" : ""}${bad ? " bad" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={`${GEAR[id].label}, ${placeText(d, id)}. Arrow keys move it.`}
            aria-pressed={picked === id}
            data-gear={id}
            onFocus={() => onPick(id)}
            onKeyDown={key(id)}
            onPointerDown={(e) => {
              const p = at(e);
              onPick(id);
              if (!p) return;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              hold.current = { id, dx: p.x - d.gear[id].x, dy: p.y - d.gear[id].y };
            }}
            onPointerMove={(e) => {
              const h = hold.current, p = h && at(e);
              if (h && p) onMove(h.id, { x: p.x - h.dx, y: p.y - h.dy });
            }}
            onPointerUp={() => (hold.current = null)}
            onPointerCancel={() => (hold.current = null)}
          >
            {/* A finger's width to grab, under the box itself. */}
            <rect className="kp-grab" x={d.gear[id].x - Math.max(wide, 4.5) / 2} y={Y(d.gear[id].y) - Math.max(b.y1 - b.y0, 4.5) / 2} width={Math.max(wide, 4.5)} height={Math.max(b.y1 - b.y0, 4.5)} />
            {rect(b, "kp-box")}
            {id === "estop" ? <circle className="kp-button" cx={s.tip} cy={Y(d.gear.estop.y)} r={1} /> : null}
            <text className="kp-name" x={face || top ? d.gear[id].x : right ? b.x0 - 0.6 : b.x1 + 0.6} y={face < 0 ? Y(-f.over) + 2.2 : face > 0 ? Y(W + f.over) - 0.8 : top ? Y(b.y1) - 0.8 : Y(d.gear[id].y) + 0.7} textAnchor={face || top ? "middle" : right ? "end" : "start"}>{GEAR[id].short}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** The table from the front: the fronts in each bay, the grey panel with its notch, and the E-stop behind it. */
export function FrontView({ d, r }: { d: Design; r: Review }) {
  const f = d.facts, L = r.L, W = f.outer, H = f.inside + f.mdf, Z = (z: number) => H - z, g = L.leg;
  const box = (x: number, z: number, w: number, h: number, cls: string, key?: string | number) => <rect key={key} className={cls} x={x} y={Z(z + h)} width={Math.max(0, w)} height={Math.max(0, h)} />;
  // Behind the grey panel and not reached through it: it is reached from the side.
  const s = L.stop, behind = s.bay === "right" && d.bays.right.kind === "panel" && !L.notch;
  return (
    <svg className="kreg-front" viewBox={`${-f.over - 1} -1 ${W + 2 * f.over + 2} ${H + 5}`} role="img" aria-label="The table from the front" data-testid="kreg-front">
      {L.studs.map((x, i) => box(x, L.studBottom, f.stud, f.studHigh, "kp-stud", i))}
      {d.bays.right.kind === "panel" ? box(L.bays.right.x + f.panelGap, 0, W - g - L.bays.right.x - f.panelGap, L.opening, "kf-panel") : null}
      {L.notch ? box(L.notch.x, L.opening - L.notch.h, L.notch.w, L.notch.h, "kf-notch") : null}
      {BAYS.map((id) => {
        const c = r.cabs[id];
        if (!c || c.error) return null;
        const w = c.sizes.width / 0.0254, h = c.sizes.height / 0.0254, x = L.room[id].x + (L.room[id].w - w) / 2;
        // Fronts and shelves as the cabinet's own parts have them.
        const inside = c.parts.filter((p) => p.name === "Drawer front" || /shel/i.test(p.name)).flatMap((p) => p.copies.map((q) => ({ front: p.name === "Drawer front", x: x + q.at[0] / 0.0254, z: q.at[2] / 0.0254, w: p.blank[0] / 0.0254, h: p.blank[2] / 0.0254 })));
        return (
          <g key={id}>
            {box(x, 0, w, h, "kp-cab")}
            {inside.map((q, i) => box(q.x, q.z, q.w, q.h, q.front ? "kf-front" : "kf-shelf", i))}
          </g>
        );
      })}
      {r.fillers.map((q, i) => box(q.x, 0, q.w, q.h, "kf-filler", i))}
      {box(L.studs[0] - f.switchOver, L.opening - f.switchDown, f.stud + f.switchOver, f.switchDown - (f.inside - L.studBottom - f.rail), "kf-switch")}
      <rect className={`kf-stop${behind ? " far" : ""}`} x={s.box.x0} y={Z(s.up + f.stopHigh / 2)} width={s.box.x1 - s.box.x0} height={f.stopHigh} />
      <circle className="kp-button" cx={s.tip} cy={Z(s.up)} r={0.9} />
      {box(0, -3.5, g, f.inside + 3.5, "kp-leg")}
      {box(W - g, -3.5, g, f.inside + 3.5, "kp-leg")}
      {box(g, f.inside - f.rail, W - 2 * g, f.rail, "kf-rail")}
      {box(-f.over, f.inside, W + 2 * f.over, f.mdf, "kf-mdf")}
      {box(g, -f.mdf, W - 2 * g, f.mdf, "kf-mdf")}
      {box(g, -f.mdf - f.rail, W - 2 * g, f.rail, "kf-rail solid")}
    </svg>
  );
}
