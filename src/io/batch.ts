// A short label for the folder and the bench. Only the full ID identifies the export.
export function isBatch(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
}

export function batchCode(id: string): string {
  if (!isBatch(id)) throw new Error("Invalid batch ID. Export the job again.");
  return id.slice(0, 8).toUpperCase();
}
