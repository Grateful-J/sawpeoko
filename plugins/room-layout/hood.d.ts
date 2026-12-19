import type { Room, Cab } from "./room.js";
import type { Appliance } from "./appliancekinds.js";
import type { Item } from "./items.js";
export function hoodProblem(room: Room, a: Appliance, cabs: Cab[]): string;
export function hoodItems(room: Room, a: Appliance): Item[];
