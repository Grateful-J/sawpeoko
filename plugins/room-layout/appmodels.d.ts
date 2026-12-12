import type { Room, V3 } from "./room.js";
import type { Appliance } from "./appliancekinds.js";
export type Mat = "appliance_white" | "appliance_steel" | "appliance_black" | "appliance_trim" | "appliance_rack";
export function modelParts(room: Room, a: Appliance): { name: string; mat: Mat; positions: V3[]; faces: number[][][] }[] | null;
