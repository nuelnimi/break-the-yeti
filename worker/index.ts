import { DurableObject } from "cloudflare:workers";
import { attackResponse } from "@/server/attack";
import { mcpResponse } from "@/server/mcp";
import { starterResponse } from "@/server/starter";
import { stateResponse } from "@/server/state";

type Env = { ARENA: DurableObjectNamespace<Arena>; ASSETS: Fetcher };

/**
 * The whole API lives in one object, so every visitor shares the same rate limit,
 * the same two-second cache and the same queue for the two-vault demo.
 */
export class Arena extends DurableObject<Env> {
  async fetch(request: Request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/state" && request.method === "GET") return stateResponse();
    if (pathname === "/api/attack" && request.method === "POST") {
      // Cloudflare sets this header itself, so a visitor cannot fake it.
      return attackResponse(request, request.headers.get("cf-connecting-ip") || "local", (work) => this.ctx.waitUntil(work));
    }
    if (pathname === "/api/starter" && request.method === "POST") return starterResponse(request, request.headers.get("cf-connecting-ip") || "local");
    if (pathname === "/mcp") return mcpResponse(request, request.headers.get("cf-connecting-ip") || "local", (work) => this.ctx.waitUntil(work));
    return Response.json({ error: "Not found" }, { status: 404 });
  }
}

export default {
  fetch: (request, env) =>
    /^\/(api\/|mcp$)/.test(new URL(request.url).pathname) ? env.ARENA.getByName("arena").fetch(request) : env.ASSETS.fetch(request),
} satisfies ExportedHandler<Env>;
