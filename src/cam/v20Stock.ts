import type { ProjectSetup } from "./project";

// Owner's calipers, 2026-12-19. See docs/HARDWARE-TESTS.md. Metres, as in ProjectSetup.
// The dealer's thickness includes both skins. Loose laminate is a range, never a default.
export const V20 = {
  carcass: 0.01845, front: 0.01980, box: 0.01140, back: 0.00540,
  boxRecheck: 0.01160, // approximate, for the fit comparison only
  laminate: [0.001, 0.00105],
} as const;

export function v20Stock(s: ProjectSetup): Partial<ProjectSetup> {
  const f = s.facing;
  const t = f?.thickness;
  return {
    thickness: { carcass: V20.carcass, box: V20.box, back: V20.back },
    carcassName: "Plain birch",
    dealer: { thickness: V20.front, noGrain: s.dealer?.noGrain ?? false },
    facing: f && {
      ...f,
      thickness: t && t >= V20.laminate[0] && t <= V20.laminate[1] ? t : null,
      ...(f.sheets && { sheets: { ...f.sheets, fronts: false } }),
    },
  };
}
