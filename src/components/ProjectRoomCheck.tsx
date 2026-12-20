import { useMemo } from "react";
import { check, withGrid } from "../../plugins/room-layout/room.js";
import { applianceFindings } from "../../plugins/room-layout/appliances.js";
import { surveyFindings } from "../../plugins/room-layout/survey.js";
import { baseFramesOf, cabinetsOf, roomCabsOf, voidNodeIds } from "../review/cabinets";
import { findRoom } from "../review/roomsummary";
import type { WallData } from "./WallSurvey";

// The same visible room, component frames and checks as the review packet.
// Read the current model, never project a proposed setup onto saved geometry.
export default function ProjectRoomCheck({ data, metric }: { data: WallData; metric: boolean }) {
  const { nodes, definitions, rooms, cabinets, voids, project, raw } = data;
  const warnings = useMemo(() => {
    const { room, group } = findRoom(nodes, rooms);
    if (!room || !definitions) return null;
    const { made, notes } = cabinetsOf(nodes, definitions, cabinets, metric);
    const cabs = roomCabsOf(nodes, definitions, group, made, voidNodeIds(voids, nodes));
    const fmt = (m: number) => metric ? Math.round(m * 10000) / 10 + " mm" : Math.round(m * 1000 / .0254) / 1000 + " in";
    const findings = [
      ...check(room, cabs, fmt, withGrid(project, metric), baseFramesOf(nodes, definitions, group)),
      ...applianceFindings(room, cabs, fmt),
      ...surveyFindings(room, cabs, raw, fmt),
    ];
    return [...notes, ...findings.filter(f => f.tone !== "info").map(f => f.text)];
  }, [nodes, definitions, rooms, cabinets, voids, project, raw, metric]);
  if (!warnings) return <>Room unavailable. Verify the wall measurements.</>;
  if (!warnings.length) return <>Check openings and door travel on site.</>;
  return <details open>
    <summary>Visible room · {warnings.length} to review</summary>
    {warnings.map((text, i) => <div key={i}>{text}</div>)}
  </details>;
}
