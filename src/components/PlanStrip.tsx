// The kitchen's plan as one row under the panel's tabs: each step with what there is of it, the next one lit, and a click on
// any of them goes there. The start card has the same steps, but only an empty model shows it.
import { nextStep, type PlanStep, type PlanStepId } from "../lib/kitchenPlan";

export function PlanStrip({ steps, go }: { steps: PlanStep[]; go: (step: PlanStepId) => void }) {
  const next = nextStep(steps);
  return (
    <nav className="plan-strip" aria-label="Kitchen plan" data-testid="plan-strip">
      {steps.map((s) => (
        <button key={s.id} type="button" data-step={s.id} className={s.done ? "done" : undefined} aria-current={s.id === next ? "step" : undefined} title={s.title} onClick={() => go(s.id)}>
          {s.done ? <span aria-label="done">✓ </span> : null}
          {s.label}
        </button>
      ))}
    </nav>
  );
}
