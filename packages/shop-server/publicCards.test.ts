// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { clearCards, prepareCards } from "./publicCards.mjs";
import { partsStore } from "./parts.mjs";
import { homeAssistantSettings, settings } from "./server.mjs";

const dirs: string[] = [];
function temp() {
  const dir = mkdtempSync(join(tmpdir(),"guest-cards-"));
  dirs.push(dir);
  return dir;
}
afterEach(()=>{for(const dir of dirs.splice(0)) rmSync(dir,{recursive:true,force:true});});
const scan = "SHOP-"+"A".repeat(64), other = "SHOP-"+"B".repeat(64);
const panel = "/app/123abcde_sawpeoko";
const door = { scan, role:"A2-D", name:"Door <script>", ref:"S15 #190", state:"Planned" };
const body = { v:1, job:"private job", phone:"https://ha.example", parts:[door] };

it("serves only a per-piece read-only snapshot and refreshes it after an authenticated edit", async()=>{
  const root = temp(), dir = temp();
  const cards = await prepareCards(root);
  const folder = join(root,"www","sawpeoko");
  const read = () => readFileSync(join(folder,scan+".json"),"utf8");
  const store = partsStore(dir,cards);
  await store.send(body, new Date(), panel);
  expect(readdirSync(folder).sort()).toEqual([scan+".json","card.html"]);
  expect(JSON.parse(read())).toMatchObject({scan,panel});
  expect(read()).toContain("S15 #190");
  expect(read()).not.toMatch(/<script|<form|hassio_ingress|private job/);
  const restored = partsStore(dir,cards);
  await restored.report(body.job,scan,(await restored.find(scan))!.sent,"","Broken","personal note");
  expect(read()).toContain("Bench · Broken");
  expect(read()).not.toContain("personal note");
  await restored.send({...body,parts:[{...door,scan:other}]},new Date(),panel);
  expect(readdirSync(folder).sort()).toEqual([other+".json","card.html"]);
  await expect(restored.send(body,new Date(),"/api/hassio_ingress/session")).rejects.toThrow();
  await expect(partsStore(temp()).send(body,new Date(),panel)).rejects.toThrow();
  await clearCards(root);
  expect(readdirSync(folder)).toEqual([]);
});

it("rejects non-card paths, foreign panels and symlink directories",async()=>{
  const root=temp(), folder=temp(), cards=await prepareCards(root);
  for(const path of ["../other","/api/hassio_ingress/secret","//other.example","/app/local_sawpeoko?host=x"]) {
    await expect(cards.write(scan,path,"")).rejects.toThrow();
    await expect(cards.write(path,panel,"")).rejects.toThrow();
    await expect(cards.remove(path)).rejects.toThrow();
  }
  const config=temp();
  mkdirSync(join(config,"www"));
  symlinkSync(folder, join(config,"www","sawpeoko"),"junction");
  await expect(prepareCards(config)).rejects.toThrow();
  expect(readdirSync(folder)).toEqual([]);
});

it("accepts a hostname or the existing HTTP origin and bundles the restricted HA profile",()=>{
  for (const phone_origin of ["ha.example","http://ha.example:8123","http://192.168.1.25:8123","http://ha.example"]) {
    expect(homeAssistantSettings(settings({}),{phone_origin})).toMatchObject({panel:true,phoneOrigin:phone_origin.includes("://")?phone_origin:"https://ha.example"});
  }
  const app="home-assistant/sawpeoko/";
  expect(readFileSync(app+"config.yaml","utf8")).toContain("type: homeassistant_config\n    read_only: false");
  const policy=readFileSync(app+"apparmor.txt","utf8");
  expect(policy).not.toMatch(/^\s*file,|\/homeassistant\/\*/m);
  expect(policy).toContain("/homeassistant/www/sawpeoko/SHOP-*.json");
});

it("keeps the HA hostname on guest cards even during temporary editor recovery",()=>{
  for(const phone_origin of ["ha.example","https://ha.example","http://homeassistant.local:8080","http://192.168.1.2:8123"]) {
    for(const allow_direct_editor of [false,true])
      expect(homeAssistantSettings(settings({}),{phone_origin,allow_direct_editor})).toMatchObject({panel:true});
  }
  expect(homeAssistantSettings(settings({}),{phone_origin:"http://homeassistant.local:8765"})).toMatchObject({panel:false});
});
