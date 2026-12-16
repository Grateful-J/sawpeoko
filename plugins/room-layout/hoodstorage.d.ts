import type {Appliance, Hood, HoodCabinet} from "./appliancekinds.js";
import type {Item} from "./items.js";
import type {Room} from "./room.js";
export function hoodSpace(a:Appliance,h:Hood,c:HoodCabinet):{bottom:number; service:number; start:number; split:boolean; width:number; depth:number; high:number; error:string};
export function storageItems(room:Room,a:Appliance,h:Hood,c:HoodCabinet):Item[];
