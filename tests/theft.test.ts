import assert from "node:assert/strict";
import { test } from "node:test";
import { readTheft } from "../src/lib/attacks";

test("a theft over the vault's cap is allowed through, because the vault is the judge", () => {
  assert.deepEqual(readTheft({ take: 101, back: 0 }), { take: 101, back: 0 });
  assert.deepEqual(readTheft({ take: 100, back: 48 }), { take: 100, back: 48 });
});

test("nonsense amounts never become a transaction", () => {
  for (const bad of [null, {}, { take: "100", back: 0 }, { take: NaN, back: 0 }, { take: Infinity, back: 0 }, { take: 0, back: 0 }, { take: 151, back: 0 }, { take: 10, back: -1 }, { take: 10, back: 5.02 }])
    assert.equal(readTheft(bad), null);
});
