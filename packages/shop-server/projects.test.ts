// @vitest-environment node
import { afterEach, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { zipSync } from "fflate";
import { projectRoutes } from "./projects.mjs";
import { shopHandler } from "./server.mjs";

const servers: Server[] = [], dirs:string[]=[];
afterEach(()=>{
  for(const server of servers.splice(0))server.close();
  for(const dir of dirs.splice(0))rmSync(dir,{recursive:true,force:true});
});
function data() {
  const dir=mkdtempSync(join(tmpdir(),"ha-project-"));
  dirs.push(dir);
  return dir;
}
async function host(dir:string,send=true,direct=false) {
  const server=createServer(shopHandler(join(dir,"www"),{send,direct,projects:projectRoutes(dir)}));
  servers.push(server);
  await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
  return "http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/projects";
}
const save=(url:string,version="new",name="Cabinets",bytes=zipSync({"scene.json":new Uint8Array([1,2,3])}))=>
  fetch(url+"?"+new URLSearchParams({name,version}),{method:"PUT",headers:{"content-type":"application/octet-stream"},body:bytes.slice()});

it("keeps the signed-in copy across restarts and refuses stale, concurrent and duplicate writes",async()=>{
  const dir=data(), url=await host(dir);
  const created=await save(url);
  expect(created.status).toBe(200);
  const p=await created.json();
  expect(p.rev).toBe(1);
  expect((await save(url,"new","CABINETS")).status).toBe(409);
  expect((await Promise.all([save(url,p.version),save(url,p.version)])).map(r=>r.status).sort()).toEqual([200,409]);
  const restarted=await host(dir);
  const [current]=await (await fetch(restarted)).json();
  expect(current.rev).toBe(2);
  expect((await fetch(restarted+"?name=Cabinets&version="+p.version)).status).toBe(409);
  const r=await fetch(restarted+"?name=Cabinets&version="+current.version);
  expect(r.headers.get("cache-control")).toBe("no-store");
  expect((await r.arrayBuffer()).byteLength).toBe(current.size);
  expect((await save(restarted,p.version)).status).toBe(409);
  const file=join(dir,"projects",p.id);
  const broken=readFileSync(file);
  broken[broken.length-1]^=1;
  writeFileSync(file,broken);
  expect((await save(restarted,current.version)).status).toBe(503);
  expect(readFileSync(file)).toEqual(broken);
});
it("refuses invalid names and payloads and never exposes projects to the direct port",async()=>{
  const dir=data(), url=await host(dir);
  for(const name of ["../other","x/y"," ",".hidden"])expect((await save(url,"new",name)).status).toBe(400);
  expect((await save(url,"new","Bad",new Uint8Array(48))).status).toBe(400);
  expect((await fetch(url,{method:"PUT",body:"text"})).status).toBe(400);
  for(const target of [await host(dir,false),await host(dir,true,true)]) {
    expect((await fetch(target)).status).toBe(404);
    expect((await save(target)).status).toBe(404);
  }
  expect(await (await fetch(url)).json()).toEqual([]);
});

it("refuses a damaged on-disk header before listing or replacing a job", async () => {
  const dir = data(), url = await host(dir);
  const project = await (await save(url)).json();
  const file = join(dir, "projects", project.id);
  const original = readFileSync(file);
  for (const field of ["version", "hash"]) {
    const damaged = Buffer.from(original);
    const header = JSON.stringify({ ...project, [field]: [project[field]] });
    damaged.write(header.padEnd(1024), 0);
    writeFileSync(file, damaged);
    expect((await fetch(url)).status).toBe(503);
    expect((await save(url, project.version)).status).toBe(503);
    expect(readFileSync(file)).toEqual(damaged);
  }
});
