// The words for a step that fits a by-hand piece: how it attaches, from the cabinet's own by-hand note (the planner's rows marked
// "Hand"), shortened to a line or two. Pure: it reads the rows and changes nothing.

/** A by-hand piece's step, from the cabinet's own by-hand note (the planner's rows marked "Hand"): how it attaches, in a
 * few words. Null when this kind of piece has no words here: its step then points at the By hand list, as before. */
export function handWords(name: string, rows: readonly (readonly unknown[])[]): string[] | null {
  const hand = rows.filter((r) => r[4] === "Hand");
  const note = (label: string): string[] => hand.filter((r) => r[0] === label).map((r) => String(r[1]));

  // A tray's strip is named for its tray and side ("Tray 1 left strip"); its note is the "Runner strip" row.
  if (/runner strip$/i.test(name) || /^tray \d+ (left|right) strip$/i.test(name)) {
    const m = /bottoms (.+?) up from the cabinet's floor/.exec(note("Runner strip")[0] ?? "");
    return [
      "Glue and screw one to each side under every tray, flush with the side's front edge.",
      ...(m ? [`Their bottoms: ${m[1]} up from the cabinet's floor.`] : []),
    ];
  }
  if (/^blind stile$/i.test(name)) {
    const t = note("Blind stile")[0] ?? "";
    const m1 = /flush with the carcass front, (.+?) from the cabinet's (left|right) side/.exec(t);
    const m2 = /Screw down through the (.+?) and up through the bottom/.exec(t);
    return [
      m1
        ? `Stand it on the bottom, ${m1[1]} from the cabinet's ${m1[2]} side, its face flush with the carcass front.`
        : "Stand it on the bottom behind the blind panel, its face flush with the carcass front.",
      `Screw into its ends: down through the ${m2 ? m2[1] : "top"}, up through the bottom.`,
    ];
  }
  if (/^blind panel$/i.test(name)) {
    const m = /, ([^,]+?) from the door's edge/.exec(note("Blind panel")[0] ?? "");
    return [
      "Screw it to the blind stile from inside the cabinet.",
      ...(m ? [`Leave ${m[1]} between it and the door.`] : []),
    ];
  }
  if (/sink posts?( \d+)?$/i.test(name)) return ["Two to each side, under where the rail goes: construction adhesive and screws."];
  if (/sink rails?( \d+)?$/i.test(name)) {
    const m = /A rail (.+?) below the top/.exec(note("Sink support")[0] ?? "");
    return [
      `One on its two posts each side${m ? `, ${m[1]} below the top` : ""}: construction adhesive and screws.`,
      "Try the sink itself before you fix the rails.",
    ];
  }
  if (/^microwave rails?\b/i.test(name)) return ["Glue and screw each rail to the shelf it meets, its face flush with the carcass front."];
  if (/^microwave side strips?\b/i.test(name))
    return ["Glue and screw one to each side from inside the opening, its face flush with the carcass front."];
  if (/end panel$/i.test(name)) {
    const m = /its front flush with the (doors|drawer fronts|carcass)\b/.exec(note(name).join(" "));
    if (!m) return null;
    return [`Clamp it on, its front flush with the ${m[1] === "carcass" ? "carcass front" : m[1]}.`, "Screw it on from inside the cabinet, 1 1/8 in screws."];
  }
  if (/^toe kick skin$/i.test(name)) return ["In front of the toe kick: glue it, and pin or screw it from behind.", "Scribe it to the floor as needed."];
  return null;
}
