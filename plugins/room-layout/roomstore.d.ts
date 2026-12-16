export const KEEP: number;
export const BUDGET: number;
/** Keep a room under its key, and earlier ones as far as there is space: the oldest go first, the one it replaced last. */
export function keepRoom<T>(all: Record<string, T>, key: string, next: T, was?: string | null, most?: { keep?: number; budget?: number }): Record<string, T>;
