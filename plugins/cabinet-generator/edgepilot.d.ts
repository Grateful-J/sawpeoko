export interface EdgePilot { edgeSetback: number; edgeDiameter: number; edgeDepth: number }
export function readPilot(raw: unknown): EdgePilot | null;
