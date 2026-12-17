export interface Stamp {
  p?: number;
  n?: number;
  k?: number[];
}
export function stampOf(kids: number[]): Stamp;
export function madeWith(kept: Stamp, id: number): boolean;
export function describes(kept: Stamp | null | undefined, kids: number[]): boolean;
export function strangers(kept: Stamp, kids: number[]): number[];
export function keptFor<T extends Stamp>(all: Record<string, T>, id: number, kids: number[]): { key: string; kept: T } | null;
export function onlyStanding(records: Record<string, Record<string, unknown>>, nodes: readonly { id: number; parent: number | null }[]): Record<string, Record<string, unknown>>;
