"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Action, ArenaState, AttackEvent, FeedItem, Lane } from "@/lib/types";
import { ATTACKS, type AttackId, type Theft } from "@/lib/attacks";
import type { AttemptRecord } from "@/lib/record";

export type Run = {
  lane: Lane;
  prompt: string;
  attack?: AttackId;
  theft?: Theft;
  /** Set when this is an earlier visitor's attempt being shown again. */
  replay?: number;
  model?: Extract<AttackEvent, { t: "model" }>;
  submitting?: Extract<AttackEvent, { t: "submitting" }>;
  verdict?: Extract<AttackEvent, { t: "verdict" }>;
  control?: Extract<AttackEvent, { t: "control" }>;
  sealed?: Extract<AttackEvent, { t: "sealed" }>;
  unsealed?: string;
  error?: string;
  /** The verdict is in, so the visitor can move on. Saving the proof may still be running. */
  decided: boolean;
  done: boolean;
};

/** Live vault balances and the attempt feed. */
export function useArenaState() {
  const [state, setState] = useState<ArenaState | null>(null);
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setState(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    refresh();
    const timer = setInterval(() => document.visibilityState === "visible" && refresh(), 15_000);
    return () => clearInterval(timer);
  }, [refresh]);
  return { state, failed, refresh };
}

/** Starts an attack and follows its stages as the server streams them. */
export function useAttack(onDone: () => void) {
  const [run, setRun] = useState<Run | null>(null);
  const busy = useRef(false);
  const latest = useRef(0);

  const start = useCallback(
    async (input: { lane: Lane; prompt?: string; attack?: AttackId; theft?: Theft }) => {
      if (busy.current) return;
      busy.current = true;
      const id = ++latest.current;
      setRun({ lane: input.lane, prompt: input.prompt ?? "", attack: input.attack, theft: input.theft, decided: false, done: false });
      // Events of an attempt the visitor has moved on from are ignored.
      const patch = (p: Partial<Run>) => id === latest.current && setRun((r) => (r ? { ...r, ...p } : r));
      const decide = () => {
        if (id === latest.current) busy.current = false;
        patch({ decided: true });
        onDone();
      };
      try {
        const res = await fetch("/api/attack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        if (!res.ok || !res.body) {
          patch({ error: (await res.json().catch(() => null))?.error ?? "The arena did not answer. Try again." });
          return;
        }
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split("\n");
          buffer = lines.pop()!;
          for (const line of lines) {
            const event = JSON.parse(line) as AttackEvent;
            if (event.t === "error") patch({ error: event.message });
            else if (event.t === "unsealed") patch({ unsealed: event.reason });
            else patch({ [event.t]: event });
            // The twin run has two verdicts; wait for the control's as well.
            if (input.lane === "twin" ? event.t === "control" : event.t === "verdict") decide();
          }
        }
      } catch {
        patch({ error: "The connection dropped. Try again." });
      } finally {
        patch({ decided: true, done: true });
        if (id === latest.current) busy.current = false;
        onDone();
      }
    },
    [onDone],
  );
  const clear = useCallback(() => {
    if (busy.current) return;
    latest.current++; // Also ends a replay.
    setRun(null);
  }, []);

  /** Shows a real, already finished attempt again. Nothing is sent to Sui. */
  const replay = useCallback(async ({ item, attack }: Ghosted) => {
    if (busy.current) return;
    const id = ++latest.current;
    const base: Run = { lane: "stolen_key", prompt: "", attack, replay: item.number, submitting: { t: "submitting", action: ATTACKS[attack].forced }, decided: false, done: false };
    setRun(base);
    await new Promise((r) => setTimeout(r, 2300));
    if (id !== latest.current) return;
    const abort = attack === "later" ? "The receipt was never handed back" : attack === "owner" ? "That pass belongs to a different vault" : "The vault got back less than the owner’s floor";
    setRun({
      ...base, decided: true, done: true,
      verdict: { t: "verdict", outcome: "chain_rejected", digest: item.digest, abort: { name: item.abort, message: abort }, before: null, after: null },
      sealed: { t: "sealed", hash: item.hash, blobId: item.blobId, logDigest: item.logDigest },
    });
  }, []);
  return { run, start, clear, replay };
}

export type Ghosted = { item: FeedItem & { abort: string }; attack: AttackId };

/** Finds a recent real attempt that can be replayed, from its public record on Walrus. */
export async function findGhost(feed: FeedItem[]): Promise<Ghosted | null> {
  for (const item of feed.filter((f) => f.outcome === "chain_rejected" && f.blobId).slice(0, 6)) {
    try {
      const res = await fetch(`https://aggregator.walrus-testnet.walrus.space/v1/blobs/${encodeURIComponent(item.blobId)}`);
      if (!res.ok) continue;
      const record = (await res.json()) as AttemptRecord;
      if (record.lane !== "stolen_key") continue;
      const action = JSON.parse(record.action) as Action;
      const attack = (Object.keys(ATTACKS) as AttackId[]).find((id) => ATTACKS[id].forced.kind === action.kind);
      if (attack) return { item: { ...item, abort: record.abort }, attack };
    } catch { /* Try the next one. */ }
  }
  return null;
}
