import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalBytes, RECORD_KEYS, sha256, toHex, type AttemptRecord } from "../src/lib/record";

const record = Object.fromEntries(RECORD_KEYS.map((k) => [k, k === "v" ? "1" : `${k}-value`])) as AttemptRecord;
const hash = async (r: AttemptRecord) => toHex(await sha256(canonicalBytes(r)));

test("key order does not change the hash", async () => {
  const reversed = Object.fromEntries(Object.entries(record).reverse()) as AttemptRecord;
  assert.equal(await hash(reversed), await hash(record));
});
test("changing any single field changes the hash", async () => {
  const original = await hash(record);
  for (const key of RECORD_KEYS) assert.notEqual(await hash({ ...record, [key]: record[key] + "x" }), original, key);
});
test("missing and extra fields are refused", () => {
  const { digest: _, ...missing } = record;
  assert.throws(() => canonicalBytes(missing as AttemptRecord), /missing/);
  assert.throws(() => canonicalBytes({ ...record, note: "hi" } as AttemptRecord), /Unexpected/);
});
