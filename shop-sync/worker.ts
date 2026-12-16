import { check, PAGE } from "../src/progress/exchange";

interface Statement { bind(...args: (string | number)[]): Statement }
interface Env {
  DB: { prepare(sql: string): Statement; batch(s: Statement[]): Promise<{ results: {seq: number; payload: string}[] }[]> };
  SHOP_KEY: string;
  SHOP_ORIGINS: string;
}

export default {
  async fetch(request: Request, env: Env) {
    const origin = request.headers.get("Origin");
    if (!origin || origin === "null" || !env.SHOP_ORIGINS?.split(",").map(s => s.trim()).includes(origin) ||
        new URL(request.url).pathname !== "/marks") return new Response(null, { status: 403 });
    const headers = {
      "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "3600",
      "Cache-Control": "no-store", Vary: "Origin",
    };
    const reply = (status: number) => new Response(null, { status, headers });
    if (request.method === "OPTIONS") return reply(204);
    if (request.method !== "POST") return reply(405);
    if (!env.SHOP_KEY || env.SHOP_KEY.length < 32 || request.headers.get("Authorization") !== "Bearer " + env.SHOP_KEY) return reply(401);
    const length = Number(request.headers.get("Content-Length"));
    if (!length || length > 220000 || request.headers.get("Content-Type") !== "application/json") return reply(400);
    const input: unknown = await request.json().catch(() => null);
    try { check(input); } catch { return reply(400); }
    const { job, cursor, marks } = input;
    const writes = marks.map(m => env.DB.prepare("INSERT INTO marks(job,id,payload) VALUES(?,?,?) ON CONFLICT(job,id) DO NOTHING").bind(job, m.id, JSON.stringify(m)));
    const read = env.DB.prepare("SELECT seq,payload FROM marks WHERE job=? AND seq>? ORDER BY seq LIMIT ?").bind(job, cursor, PAGE);
    const rows = (await env.DB.batch([...writes, read]))[writes.length].results;
    return Response.json({ job, cursor: rows.at(-1)?.seq ?? cursor, marks: rows.map(r => JSON.parse(r.payload)) }, { headers });
  },
};
