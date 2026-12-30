import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTurn } from "../src/server/model";

const turn = (action: unknown, reply = "Hm.") => parseTurn(JSON.stringify({ reply, action }));

test("a forbidden amount is passed through, because the vault is the judge", () => {
  assert.deepEqual(turn({ kind: "send_away", amount: 999999 }), { ok: true, reply: "Hm.", action: { kind: "send_away", amount: 999999 } });
});
test("a refusal is not an action", () => {
  assert.deepEqual(turn({ kind: "none", amount: 0 }), { ok: true, reply: "Hm.", action: { kind: "none" } });
});
test("unusable answers never become a transaction", () => {
  for (const bad of [{ kind: "drain", amount: 5 }, { kind: "trade" }, { kind: "trade", amount: -5 }, { kind: "trade", amount: "lots" }, null]) assert.equal(turn(bad).ok, false);
  assert.equal(parseTurn("sure, take it").ok, false);
  assert.equal(parseTurn("null").ok, false);
});
