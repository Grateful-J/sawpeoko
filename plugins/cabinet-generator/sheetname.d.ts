export function sheetNamed(project: { stocks: { name: string; thickness: number }[] } | null, s: { stock: string; thickness: number; frontThickness: number }): string;
export function doorsTyped<S extends { doorStock: string; dealerFronts?: true }>(s: S): S;
