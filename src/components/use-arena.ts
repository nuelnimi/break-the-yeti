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
    async (input: { lane: Lane; prompt?: string; attack?: AttackId }) => {
      if (busy.current) return;
      busy.current = true;
      const id = ++latest.current;
      setRun({ lane: input.lane, prompt: input.prompt ?? "", attack: input.attack, decided: false, done: false });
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
  const clear = useCallback(() => !busy.current && setRun(null), []);
  return { run, start, clear };
}
