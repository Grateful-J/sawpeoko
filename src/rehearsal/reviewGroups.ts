import { sha256Hex } from "../lib/sha256";
import { nestPieces, type NestPiece } from "../plans/nestmatch";
import type { ReviewInput } from "../review/packet";
import type { Finding } from "./review";

export type CheckGroup = { title: string; rows: Finding[]; mark?: string };

// Only repeated part reminders share a decision. Never merge errors, even identical ones.
// The original rows still drive navigation, filtering and the full checklist.
export function groupChecks(rows: Finding[], pieces: NestPiece[], scope: string) {
  const owners = new Map<string, NestPiece["owner"]>();
  for (const { p, owner } of pieces) owners.set(p.tag, owners.has(p.tag) ? null : owner);
  const groups = new Map<string, CheckGroup>();
  rows.forEach((row, index) => {
    const repeated = row.kind === "Face mounting" || row.kind === "Manual fit";
    const owner = repeated && row.tag ? owners.get(row.tag) : null;
    const key = owner ? row.kind + "/" + owner.id : String(index);
    const group = groups.get(key);
    if (group) {
      group.rows.push(row);
      return;
    }
    const title = owner ? row.kind + " · " + owner.name : row.kind;
    const site = row.kind === "Room" && row.item === "warning";
    groups.set(key, { title, rows: [row], mark: site ? scope + "." + index : undefined });
  });
  return [...groups.values()];
}

export function reviewScope(input: ReviewInput, rows: Finding[]) {
  // Layout alone cannot distinguish a new sill, appliance, wall survey or cabinet position.
  return "sawpeoko.roomReview.v1." + sha256Hex(JSON.stringify([
    input.title, input.nesting?.hash, input.roomStore, input.wallSurvey, input.projectStore,
    input.cabinetStore, input.voidStore, input.nodes.map(n => [n.id, n.parent, n.xform]), rows,
  ]));
}

export function reviewGroups(input: ReviewInput, rows: Finding[]) {
  const { orphans, byOwner } = nestPieces(input);
  return groupChecks(rows, [...orphans, ...[...byOwner.values()].flat()], reviewScope(input, rows));
}

export function readMarks(groups: CheckGroup[]) {
  const marks = new Set<string>();
  try {
    for (const { mark } of groups) if (mark && localStorage.getItem(mark) === "reviewed") marks.add(mark);
  } catch {
    return { marks: new Set<string>(), temporary: true };
  }
  return { marks, temporary: false };
}

/** Read-only notes attached to a specific layout. Never change checks or machine settings. */
export function layoutNotes(raw: unknown, hash: string | undefined): string[] {
  if (!hash || !raw || typeof raw !== "object") return [];
  const { layout, lines } = raw as { layout?: unknown; lines?: unknown };
  if (layout !== hash || !Array.isArray(lines) || lines.length > 32 ||
      !lines.every(s => typeof s === "string" && s.length <= 360 && !/[\u0000-\u001f\u007f]/.test(s))) return [];
  return lines;
}
