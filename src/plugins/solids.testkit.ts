/** Whether a solid is closed, every edge used once each way, and its faces wound outward: worked out from the mesh alone. */
export function solidProblem(m: { positions: number[][]; faces: number[][][] }): string | null {
  const edges = new Map<string, number>();
  let volume = 0;
  for (const f of m.faces)
    for (const l of f) {
      l.forEach((i, k) => edges.set(`${i},${l[(k + 1) % l.length]}`, (edges.get(`${i},${l[(k + 1) % l.length]}`) ?? 0) + 1));
      // A hole's loop runs the other way round, so its fan takes its own area off.
      for (let k = 1; k + 1 < l.length; k++) {
        const [a, b, c] = [l[0], l[k], l[k + 1]].map((i) => m.positions[i]);
        volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      }
    }
  for (const [e, n] of edges) {
    const [i, j] = e.split(",");
    if (n !== 1 || edges.get(`${j},${i}`) !== 1) return `edge ${e} is open or used twice`;
  }
  return volume > 0 ? null : `inside out (${volume})`;
}
/** A solid's volume (m³), from its faces. */
export function volumeOf(m: { positions: number[][]; faces: number[][][] }): number {
  let v = 0;
  for (const f of m.faces) for (const l of f) for (let k = 1; k + 1 < l.length; k++) {
    const [a, b, c] = [l[0], l[k], l[k + 1]].map((i) => m.positions[i]);
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
}
