import type { Room, Opening, Cab, FrameBox } from "./room.js";
import type { Spot } from "./placespot.js";
export interface Measurement {
  wall: number;
  right: boolean;
  offset: number;
  width: number;
  height: number;
  sill: number;
}
export function measureWindow(room: Room, o: Opening, right: boolean): Measurement;
export function windowOnWall(room: Room, m: Measurement, edit?: Opening): { opening: Opening } | { error: string };
export function underWindow(room: Room, o: Opening, cab: Cab, cabs: Cab[], frames: FrameBox[]): { spot: Spot } | { error: string };
