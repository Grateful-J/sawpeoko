// A picture of the assembly in Shop Mode: the phone card's own (plans/phonePictures.ts; the server draws the same strings in
// packages/shop-server/card.mjs), each shape a letter for how it is drawn and an outline. The colours are in Production.css.
import type { Mark } from "../plans/phonePictures";

/** The sheet a picture is drawn on (phonePictures.ts, PIC_W and PIC_H), written again so this stays out of its chunk. */
const W = 680;
const H = 600;

type Props = {
  pic: readonly string[];
  /** What it shows, for a screen reader. */
  says: string;
  marks?: readonly Mark[];
  /** A piece laid over the picture: where it goes. */
  over?: readonly string[];
  /** The label of the piece in hand, drawn dark. */
  mine?: string;
  /** The numbers that show what not to do, in red. */
  wrong?: readonly number[];
};

const draw = (shapes: readonly string[]) => shapes.map((s, i) => <path key={i} className={s[0]} d={s.slice(1)} />);

export function StepPicture({ pic, says, marks = [], over, mine, wrong = [] }: Props) {
  if (!pic.length) return null;
  return (
    <svg className="step-pic" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={says}>
      {draw(pic)}
      {over && <g className="over">{draw(over)}</g>}
      {marks.map(([x, y, label], i) => {
        const w = Math.max(44, label.length * 17 + 18);
        const cx = Math.min(Math.max(x, w / 2 + 2), W - w / 2 - 2);
        const cy = Math.min(Math.max(y, 22), H - 22);
        const look = mine && label.split(", ").includes(mine) ? " mine" : wrong.includes(Number(label)) ? " wrong" : "";
        return (
          <g key={i} className={`mark${look}`}>
            <rect x={cx - w / 2} y={cy - 20} width={w} height={40} rx={8} />
            <text x={cx} y={cy + 11}>
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
