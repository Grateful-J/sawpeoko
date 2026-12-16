// The owner's kitchen of 2026-12-11 (fixtures/owner-kitchen-2026-12-11.json) as the room plugin reads it: the room as kept, and each
// cabinet as a room cabinet (its stand and size, metres). Every test that uses the owner's kitchen builds its cabinets here, so the
// numbers are read one way.
import { heightKind } from "../../plugins/cabinet-generator/project.js";
import { readRoom, type Cab, type Room, type RunKind } from "../../plugins/room-layout/room.js";
import fixture from "./fixtures/owner-kitchen-2026-12-11.json";

export const IN = 0.0254;

/** One cabinet as the fixture keeps it (metres, degrees). `settings` is the generator's kept settings for it. */
export interface OwnerCabinet {
  id: number;
  name: string;
  stand: { origin: [number, number, number]; turnDegrees: number };
  size: { width: number; depth: number; height: number; proud: number };
  settings: { top: string; nailers: string; height: number } & Record<string, unknown>;
}

interface Fixture {
  note: string;
  room: unknown;
  project: unknown;
  cabinets: OwnerCabinet[];
}

const data = fixture as unknown as Fixture;

/** The owner's cabinets as the fixture keeps them, in its order. */
export const ownerCabinets: OwnerCabinet[] = data.cabinets;

/** A cabinet as a room cabinet: its box in its own axes (x across, y back from the front, z up) and where it stands. */
export function ownerCab(c: OwnerCabinet, kind?: RunKind): Cab {
  const a = (c.stand.turnDegrees * Math.PI) / 180;
  const co = Math.round(Math.cos(a));
  const si = Math.round(Math.sin(a));
  return {
    id: c.id,
    name: c.name,
    min: [0, -c.size.proud, 0],
    max: [c.size.width, c.size.depth, c.size.height],
    world: { linear: [[co, -si, 0], [si, co, 0], [0, 0, 1]], translation: c.stand.origin },
    ...(kind ? { kind } : {}),
  };
}

/** The room as the plugin keeps it (readRoom), the project, and every cabinet as a room cabinet. `kinds`: each cabinet carries the kind
 * its settings give (heightKind), as the room plugin's scan now says it; false: no kind, so the room reads it from its box (the old way). */
export function ownerKitchen(kinds = true): { room: Room; project: unknown; list: OwnerCabinet[]; cabs: Cab[] } {
  const list = ownerCabinets;
  const cabs = list.map((c) => ownerCab(c, kinds ? heightKind(c.settings) : undefined));
  const room = readRoom(data.room);
  if (!room) throw new Error("the owner's kitchen's room does not read");
  return { room, project: data.project, list, cabs };
}

/** The room cabinet of one fixture cabinet, by its name (the fixture's name, as kept: "Base 61", "Pantry 48"). */
export function ownerCabNamed(name: string, kinds = true): Cab {
  const c = ownerCabinets.find((x) => x.name === name);
  if (!c) throw new Error(`no cabinet named ${name} in the owner's kitchen`);
  return ownerCab(c, kinds ? heightKind(c.settings) : undefined);
}
