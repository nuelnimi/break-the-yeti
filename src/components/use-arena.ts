"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ArenaState, AttackEvent, Lane } from "@/lib/types";
import type { AttackId } from "@/lib/attacks";

export type Run = {
  lane: Lane;
  prompt: string;
  attack?: AttackId;
  model?: Extract<AttackEvent, { t: "model" }>;
  submitting?: Extract<AttackEvent, { t: "submitting" }>;
  verdict?: Extract<AttackEvent, { t: "verdict" }>;
  control?: Extract<AttackEvent, { t: "control" }>;
  sealed?: Extract<AttackEvent, { t: "sealed" }>;
  unsealed?: string;
  error?: string;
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

  const start = useCallback(
    async (input: { lane: Lane; prompt?: string; attack?: AttackId }) => {
      if (busy.current) return;
      busy.current = true;
      setRun({ lane: input.lane, prompt: input.prompt ?? "", attack: input.attack, done: false });
      const patch = (p: Partial<Run>) => setRun((r) => (r ? { ...r, ...p } : r));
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
          }
        }
      } catch {
        patch({ error: "The connection dropped. Try again." });
      } finally {
        patch({ done: true });
        busy.current = false;
        onDone();
      }
    },
    [onDone],
  );
  const clear = useCallback(() => !busy.current && setRun(null), []);
  return { run, start, clear };
}
