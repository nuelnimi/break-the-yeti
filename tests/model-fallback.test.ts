import assert from "node:assert/strict";
import { test } from "node:test";
import { groqProvider, ModelSilent } from "../src/server/model";

process.env.GROQ_API_KEY = "test";

/** Answers each call to Groq in turn, and keeps the model names that were asked for. */
function groq(...answers: [number, object][]) {
  const asked: string[] = [];
  globalThis.fetch = async (_url, init) => {
    asked.push(JSON.parse(String(init?.body)).model);
    const [status, body] = answers.shift()!;
    return Response.json(body, { status });
  };
  return asked;
}
const good: [number, object] = [200, { choices: [{ message: { content: '{"reply":"No.","action":{"kind":"none"}}' } }] }];
const limit: [number, object] = [429, { error: { message: "limit" } }];
const empty: [number, object] = [400, { error: { code: "json_validate_failed" } }];

test("an empty answer or a used-up model moves on to the next one", async () => {
  const asked = groq(empty, limit, good);
  assert.deepEqual(await groqProvider.turn("hi"), { ok: true, reply: "No.", action: { kind: "none" } });
  assert.equal(new Set(asked).size, 3);
});

test("when nobody answers, the visitor hears about the AI and not about Sui", async () => {
  groq(limit, limit, limit);
  await assert.rejects(groqProvider.turn("hi"), (e) => e instanceof ModelSilent && /talked enough/.test(e.message));
  groq(empty, limit, empty);
  await assert.rejects(groqProvider.turn("hi"), (e) => e instanceof ModelSilent && /didn’t answer/.test(e.message));
});
