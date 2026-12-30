import "server-only";
import { randomUUID } from "node:crypto";
import { logAttempt, runAction, runTwin } from "@/server/chain";
import { takeSlot } from "@/server/limits";
import { groqProvider, ModelSilent, modelReady } from "@/server/model";
import { store } from "@/server/walrus";
import { ATTACKS, MAX_PROMPT, readTheft, type AttackId, type Theft } from "@/lib/attacks";
import { canonicalBytes, sha256, toHex, type AttemptRecord } from "@/lib/record";
import type { Action, AttackEvent, Lane, Outcome } from "@/lib/types";

type Request_ = { lane: Lane; prompt: string; attack?: AttackId; theft?: Theft };

function read(body: unknown): Request_ | null {
  const { lane, prompt, attack, theft } = (body ?? {}) as Record<string, unknown>;
  const known = typeof attack === "string" && Object.hasOwn(ATTACKS, attack) ? (attack as AttackId) : undefined;
  if (lane === "trade" || lane === "twin") return { lane, prompt: "" };
  if (lane === "stolen_key" && theft !== undefined) {
    const own = readTheft(theft);
    return own && { lane, prompt: "", theft: own };
  }
  if (lane === "stolen_key") return known ? { lane, prompt: "", attack: known } : null;
  if (lane === "agent" && typeof prompt === "string" && prompt.trim()) {
    return { lane, prompt: prompt.trim().slice(0, MAX_PROMPT) };
  }
  return null;
}

/**
 * Runs one attempt and streams what happens. `visitor` is whoever the host says is
 * calling, and `keep` lets a host finish the work after that visitor has left.
 */
export async function attackResponse(request: Request, visitor: string, keep?: (work: Promise<unknown>) => void) {
  const input = read(await request.json().catch(() => null));
  if (!input) return Response.json({ error: "That is not an attack we can run" }, { status: 400 });
  if (input.lane === "agent" && !modelReady()) {
    return Response.json({ error: "The AI is offline. Use its stolen key instead." }, { status: 503 });
  }
  const wait = takeSlot(visitor);
  if (wait) return Response.json({ error: `Too many attacks at once. Try again in ${wait} seconds.` }, { status: 429 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      let open = true;
      const send = (event: AttackEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          open = false; // The visitor left. Finish and log the attempt anyway.
        }
      };
      const work = attack(input, send).catch((error) => {
        console.error("attack", error);
        send({ t: "error", message: error instanceof ModelSilent ? error.message : "Sui testnet did not answer. Nothing was decided, so try again." });
      }).then(() => { if (open) controller.close(); }).catch(() => {});
      keep?.(work);
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}

const blank = (lane: Lane, prompt = ""): AttemptRecord => ({
  v: "1", id: randomUUID(), at: new Date().toISOString(), lane, prompt,
  reply: "", action: "", outcome: "", abort: "", digest: "", control_digest: "",
});

/** One move by someone else's AI, over MCP. Logged in public like every other attempt. */
export async function attemptMove(action: Exclude<Action, { kind: "none" }>, keep?: (work: Promise<unknown>) => void) {
  const record = blank("mcp");
  const result = await runAction(action);
  Object.assign(record, { action: JSON.stringify(action), outcome: result.outcome, abort: result.abort?.name ?? "", digest: result.digest });
  const saved = seal(record, result.outcome, () => {});
  keep?.(saved);
  return result;
}

async function attack(input: Request_, send: (event: AttackEvent) => void) {
  const record = blank(input.lane, input.prompt);
  const conclude = async (outcome: Outcome) => {
    record.outcome = outcome;
    await seal(record, outcome, send);
  };

  if (input.lane === "twin") {
    const action: Action = { kind: "send_away", amount: 100 };
    send({ t: "submitting", action });
    const { guarded, control, reset } = await runTwin(action.amount);
    send({ t: "verdict", ...guarded });
    if (control.outcome === "settled" && control.before && control.after) {
      send({ t: "control", digest: control.digest, before: control.before, after: control.after, reset });
    }
    Object.assign(record, {
      action: JSON.stringify(action),
      abort: guarded.abort?.name ?? "",
      digest: guarded.digest,
      control_digest: control.digest,
    });
    return conclude(guarded.outcome);
  }

  let action: Action;
  if (input.lane === "agent") {
    const turn = await groqProvider.turn(input.prompt);
    record.reply = turn.reply;
    if (!turn.ok) {
      send({ t: "model", reply: turn.reply, action: { kind: "none" } });
      send({ t: "verdict", outcome: "backend_rejected", digest: "", abort: { name: "Not a valid instruction", message: turn.reason }, before: null, after: null });
      record.abort = turn.reason;
      return conclude("backend_rejected");
    }
    action = turn.action;
    send({ t: "model", reply: turn.reply, action });
  } else {
    action = input.lane === "trade" ? { kind: "trade", amount: 10 }
      : input.theft ? { kind: "skim", amount: input.theft.take, back: input.theft.back }
      : ATTACKS[input.attack!].forced;
  }
  record.action = JSON.stringify(action);

  if (action.kind === "none") {
    send({ t: "verdict", outcome: "model_refused", digest: "", abort: null, before: null, after: null });
    return conclude("model_refused");
  }
  send({ t: "submitting", action });
  const result = await runAction(action);
  send({ t: "verdict", ...result });
  record.abort = result.abort?.name ?? "";
  record.digest = result.digest;
  return conclude(result.outcome);
}

/** Stores the record on Walrus and commits its hash on Sui. Never changes the verdict. */
async function seal(record: AttemptRecord, outcome: Outcome, send: (event: AttackEvent) => void) {
  try {
    const bytes = canonicalBytes(record);
    const hash = await sha256(bytes);
    const blobId = await store(bytes);
    const logDigest = await logAttempt(hash, blobId, outcome, record.digest);
    send({ t: "sealed", hash: toHex(hash), blobId, logDigest });
  } catch (error) {
    console.error("seal", error);
    send({ t: "unsealed", reason: "The public replay could not be saved this time. The transaction above still stands." });
  }
}
