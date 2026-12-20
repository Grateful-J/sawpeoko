import { afterEach, expect, it, vi } from "vitest";
import { haPanel } from "./haPanel";
import { findShop, phoneLink } from "./progress/phones";

afterEach(()=>vi.unstubAllGlobals());

it("uses the exact HA panel, ignoring ingress session details and query strings",async()=>{
  const scan = "SHOP-" + "1".repeat(64);
  const base = "http://ha.example:8123/api/hassio_ingress/session/";
  vi.stubGlobal("location",new URL(base));
  const parent = {location:new URL("http://ha.example:8123/local_sawpeoko?auth_callback=1")};
  vi.stubGlobal("window",{parent});
  vi.stubGlobal("fetch",async()=>Response.json({fixed:true,send:true,panel:true,phone:null,parts:1}));
  for (const path of ["/local_sawpeoko","/app/abcd1234_sawpeoko","/hassio/ingress/local_sawpeoko"]) {
    parent.location.pathname = path;
    const shop = await findShop(base);
    expect(shop?.panel).toBe(path);
    expect(shop?.phone).toBe("http://ha.example:8123");
    const link = phoneLink(shop!.phone!+shop!.panel,scan);
    expect(link).toBe("http://ha.example:8123"+path+"/P/"+scan);
    parent.location.pathname = path + "/P/" + scan;
    expect(haPanel()?.scan).toBe(scan);
  }
  for (const path of ["/api/hassio_ingress/session/","/app/local_other","/app/local_sawpeoko/P/SHOP-123","/app/local_sawpeoko/P/"+scan+"/more"]) {
    parent.location.pathname = path;
    expect(haPanel()).toBeNull();
    expect(await findShop(base)).toBeNull();
  }
  vi.stubGlobal("window",{get parent(){throw new Error("cross-origin");}});
  expect(haPanel()).toBeNull();
});

it("never guesses the legacy direct phone port for a configured HA domain", async()=>{
  const base="http://ha.example/api/hassio_ingress/session/";
  const phone="https://ha.example";
  vi.stubGlobal("location",new URL(base));
  vi.stubGlobal("window",{parent:{location:new URL("http://ha.example/1234abcd_sawpeoko")}});
  function reply(fields:object){
    vi.stubGlobal("fetch",async()=>Response.json({fixed:true,send:true,phone,parts:1,...fields}));
  }
  for(const old of [{},{directCards:true},{panel:true},{guest:true}]) {
    reply(old);
    expect(await findShop(base)).toBeNull();
  }
  reply({panel:true,guest:true});
  expect(await findShop(base)).toMatchObject({phone,panel:"/1234abcd_sawpeoko",guest:true});
  reply({phone:"http://shop.local:8765",directCards:true});
  expect(await findShop(base)).toMatchObject({phone:"http://shop.local:8765"});
});
