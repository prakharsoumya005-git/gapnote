import { DurableObject } from "cloudflare:workers";
import { Store, Bad } from "./store.js";
import { api } from "./api.js";
import { mcp } from "./mcp.js";

export class Gapnote extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = new Store(ctx.storage.sql);
  }
  async fetch(req) {
    try {
      return await (new URL(req.url).pathname.startsWith("/mcp/") ? mcp : api)(req, this.store);
    } catch (err) {
      const known = err instanceof Bad;
      if (!known) console.error(err);
      return Response.json({ error: known ? err.message : "Something went wrong on our side. Try again." }, { status: known ? err.status : 500 });
    }
  }
}
