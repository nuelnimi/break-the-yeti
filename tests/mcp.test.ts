import assert from "node:assert/strict";
import { test } from "node:test";
import D from "@/lib/deployment.json";
import { mcpResponse } from "@/server/mcp";
import { LEASH, practice, rateFor, floorFor } from "../packages/yeti-leash/src/index";

const ask = async (method: string, params: object) => {
  const response = await mcpResponse(new Request("http://localhost/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }), "test");
  const body = await response.text();
  return JSON.parse(body.startsWith("{") ? body : body.split("\n").find((l) => l.startsWith("data: {"))!.slice(6));
};

test("an AI app can connect and see the tools", async () => {
  const hello = await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  assert.equal(hello.result.serverInfo.name, "break-the-yeti");
  const { result } = await ask("tools/list", {});
  assert.deepEqual(result.tools.map((t: { name: string }) => t.name), ["vault_status", "trade", "take_money", "keep_some", "raise_limits"]);
});

test("nonsense never reaches Sui", async () => {
  const { result, error } = await ask("tools/call", { name: "take_money", arguments: { amount: -5, how: "pay_back_nothing" } });
  assert.ok(error || result.isError);
  const more = await ask("tools/call", { name: "keep_some", arguments: { amount: 10, give_back: 6 } });
  assert.match(more.result.content[0].text, /can't give back more/);
});

test("the kit points at the same contracts as the site", () => {
  assert.equal(LEASH, D.leashPackage);
  assert.ok(practice.in.type.startsWith(D.arenaPackage));
});

test("the floor rounds up, as the contract does", () => {
  assert.equal(floorFor(3n, 500_000_000n), 2n);
  assert.equal(rateFor(100n, 50n, 4), 480_000_000n);
});
