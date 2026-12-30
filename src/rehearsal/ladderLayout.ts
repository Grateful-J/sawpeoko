import { shopMark } from "./ladderMarks";
import { apply } from "../../plugins/cabinet-generator/row.js";
import { halfPieces, wallPieces } from "../../plugins/room-layout/room.js";
import type { ReviewInput } from "../review/packet";
import { findRoom } from "../review/roomsummary";
import type { Ladders } from "./ladders";

// The back rail has a unique saw tag even for a row split across multiple ladders.
export const baseLabel = (ladder: Ladders["ladders"][number]) => "LB-" + ladder.back.tag;

// Same sticks and cut order as crosscuts(). Stepping order is independent:
// set the rear rail, place sleepers from the left, then close the front.
export function layoutOf(plan: Ladders) {
  const order = new Map(plan.sticks.flatMap(s => s.cuts.map((m, i) => [m.id, i + 1] as const)));
  return plan.ladders.flatMap(ladder => {
    const { front, back, sleepers, world } = ladder;
    return [back, ...sleepers, front].map(member => {
      const { id, x, y, w, d } = member;
      const problems = plan.faults.get(id) ?? [];
      const sleeper = member !== front && member !== back;
      return {
        ladder, member, mark: shopMark(member), sleeper, problems, cut: order.get(id),
        center: apply(world, [x + w / 2, y + d / 2, member.z + member.height / 2]),
        left: x - front.x,
        axis: x + w / 2 - front.x,
      };
    });
  });
}

export type Placed = ReturnType<typeof layoutOf>[number];

export function lowWalls(input: ReviewInput) {
  const { room, group } = findRoom(input.nodes, input.roomStore);
  const transform = input.nodes.find(n => n.id === group)?.xform;
  if (!room || !transform) return [];
  const height = room.walls.height / 4;
  return [...wallPieces(room, height), ...halfPieces(room, height)].map(piece => ({ ...piece, transform }));
}
