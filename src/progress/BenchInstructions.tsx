import { useRef, useState } from "react";
import type { Row } from "./bench";
import type { Guide, Review } from "./phonePlans";
import { StepPicture } from "./StepPicture";
import type { Status } from "./status";
import type { BenchSource } from "./useCuts";

type InstructionProps = { review: Review; source: BenchSource; status: Status; row: Row; tag?: string };

export function Instructions({ review, source, status, row, tag }: InstructionProps) {
  if (row.problem || row.changed || row.saved?.hold) return <p>Resolve the warning or hold before using assembly steps.</p>;
  if (/^Base frame\b/.test(row.name))
    return <p>For frame lumber, open Cut list → Nesting → Check assembly → Ladder saw plan. Check the measured crosscut printout.</p>;
  return <Directions review={review} source={source} status={status} row={row} tag={tag} />;
}

function Directions({ review, source, status, row, tag }: InstructionProps) {
  const steps = useRef<HTMLOListElement>(null);
  const [plan, setPlan] = useState<Guide>();
  const [message, say] = useState("");
  async function load() {
    say("Checking the assembly sheet…");
    try {
      const { instructions } = await import("./phonePlans");
      const guide = await instructions(review, row, source, status);
      setPlan(guide ?? undefined);
      say(guide ? "" : "Check the layout and matching parts in Progress before using assembly steps.");
    } catch {
      say("Could not load steps. Check the assembly sheet.");
    }
  }
  const place = tag ? plan?.places.get(tag) : undefined;
  const matches = tag && plan ? plan.steps.flatMap((s, i) => (s.tags.includes(tag) ? [i] : [])) : [];
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !plan) void load();
      }}
    >
      <summary>Assembly steps</summary>
      {plan ? (
        <>
          {tag && (
            <div className="step-links">
              {place && <StepPicture pic={plan.whole} over={place.pic} marks={[place.mark]} mine={tag} says={`Where ${place.name} goes`} />}
              <b>{plan.pieces.get(tag)}</b>
              {matches.length
                ? matches.map((i) => (
                    <button
                      className="btn"
                      key={i}
                      type="button"
                      onClick={() => {
                        const item = steps.current?.querySelectorAll("li")[i];
                        item?.focus({ preventScroll: true });
                        item?.scrollIntoView({ block: "center" });
                      }}
                    >
                      Step {i + 1}
                    </button>
                  ))
                : " · No specific step. Check the assembly sheet."}
            </div>
          )}
          {plan.hardware.length > 0 && (
            <details className="bench-hardware">
              <summary>Hardware guides ({plan.hardware.length})</summary>
              {plan.hardware.map((g) => (
                <details key={g.id}>
                  <summary>{g.title}</summary>
                  {g.picture && (
                    <>
                      <StepPicture pic={g.picture.pic} marks={g.picture.marks} wrong={g.picture.wrong} says={g.title} />
                      <ol className="step-key">
                        {g.picture.key.map((say, i) => (
                          <li key={i} className={g.picture?.wrong.includes(i + 1) ? "wrong" : undefined}>
                            {say}
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                  <p>{g.what}</p>
                  {g.tools.length > 0 && (
                    <p>
                      <b>Tools</b> · {g.tools.join(" · ")}
                    </p>
                  )}
                  {g.screws.length > 0 && (
                    <p>
                      <b>Screws</b> · {g.screws.join(" · ")}
                    </p>
                  )}
                  <ol>
                    {g.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                  {g.right.length > 0 && (
                    <p>
                      <b>Check</b> · {g.right.join(" ")}
                    </p>
                  )}
                  <p className="note">{g.source}</p>
                </details>
              ))}
            </details>
          )}
          <details>
            <summary>Parts and racks ({plan.pieces.size})</summary>
            <ul>
              {[...plan.pieces].map(([id, piece]) => (
                <li key={id}>{piece}</li>
              ))}
            </ul>
          </details>
          <ol aria-label="Assembly order" ref={steps}>
            {plan.steps.map((s, i) => (
              <li key={i} tabIndex={-1}>
                <StepPicture pic={s.pic} marks={s.marks} mine={tag} says={s.title} />
                <b>{s.title}</b>
                {tag && s.tags.includes(tag) && <strong className="bench-hit"> · #{tag}</strong>}
                <p>{s.lines.join(" ")}</p>
              </li>
            ))}
          </ol>
          {plan.checks.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </>
      ) : (
        <p role="status">{message}</p>
      )}
    </details>
  );
}
