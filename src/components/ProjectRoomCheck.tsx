import { useMemo } from "react";
import { check, withGrid } from "../../plugins/room-layout/room.js";
import { applianceFindings } from "../../plugins/room-layout/appliances.js";
import { surveyFindings } from "../../plugins/room-layout/survey.js";
import { baseFramesOf, cabinetsOf, roomCabsOf, voidNodeIds } from "../review/cabinets";
import { findRoom } from "../review/roomsummary";
import { lenU, type Units } from "../nesting/format";
import type { WallData } from "./WallSurvey";

// The same visible room, component frames and checks as the review packet.
// Read the current model, never project a proposed setup onto saved geometry.
export default function ProjectRoomCheck({ data, metric, rounding }: { data: WallData; metric: boolean; rounding: Units }) {
  const { nodes, definitions, rooms, cabinets, voids, project, raw } = data;
  const warnings = useMemo(() => {
    const { room, group } = findRoom(nodes, rooms);
    if (!room || !definitions) return null;
    const { made, notes } = cabinetsOf(nodes, definitions, cabinets, metric);
    const cabs = roomCabsOf(nodes, definitions, group, made, voidNodeIds(voids, nodes));
    const fmt = (m: number) => lenU(m, rounding);
    const findings = [
      ...check(room, cabs, fmt, withGrid(project, metric), baseFramesOf(nodes, definitions, group)),
      ...applianceFindings(room, cabs, fmt),
      ...surveyFindings(room, cabs, raw, fmt),
    ];
    return [...notes, ...findings.filter(f => f.tone !== "info").map(f => f.text)];
  }, [nodes, definitions, rooms, cabinets, voids, project, raw, metric, rounding]);
  if (!warnings) return <>Room unavailable. Verify the wall measurements.</>;
  if (!warnings.length) return <>Check openings and door travel on site.</>;
  return <details open>
    <summary>Visible room · {warnings.length} to review</summary>
    {warnings.map((text, i) => <div key={i}>{text}</div>)}
  </details>;
}
