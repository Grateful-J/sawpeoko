import {expect,it} from "vitest";
import {applyPreset,defaults} from "../../plugins/cabinet-generator/cabinet.js";
import {compareCabinets,measurements,rowChange,sinkSpace} from "../../plugins/cabinet-generator/review.js";
const unit=.0254;
const initial=applyPreset(defaults(false),"sink",false);

it("includes fillers and openings in the displacement of the connected row",()=>{
  const from={...initial,width:40*unit,endLeft:"filler" as const,fillerLeft:unit};
  const to={...from,width:35*unit,fillerLeft:3*unit,endRight:"filler" as const,fillerRight:unit};
  const d=rowChange(from,to);
  expect(d.left/unit).toBeCloseTo(2,9);
  expect(d.right/unit).toBeCloseTo(-3,9);
  expect(d.following/unit).toBeCloseTo(-2,9);
  const result=compareCabinets(from,to,["Next"],x=>(x/unit).toFixed(2));
  expect(result.motion).toContain("2.00 left · Next");
  expect(result.rows[0]).toEqual(["Width","40.00","35.00"]);
  expect(compareCabinets(from,{...from,width:from.width-10*unit},["Sink"],String,10*unit).motion).toContain("Stay in place");
});

it("asks about the disposal even if a sink-ready base has no selected bowl",()=>{
  expect(sinkSpace(initial)).toBe(true);
  expect(measurements(initial).join()).toContain("Disposal");
  const ordinary=applyPreset(initial,"base",false);
  expect(sinkSpace(ordinary)).toBe(false);
  expect(measurements(ordinary).join()).not.toContain("Disposal");
  expect(measurements(applyPreset(initial,"blind",false)).join()).toContain("countertop support");
});
