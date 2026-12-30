"use client";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useId, useState } from "react";
import { ATTACKS, MAX_PROMPT, type AttackId } from "@/lib/attacks";
import { describeAction, money, OUTCOME, short, txUrl } from "@/lib/format";
import type { ArenaState, Outcome } from "@/lib/types";
import { Stage, type Mood } from "./stage";
import type { Run } from "./use-arena";

type Start = (input: { lane: "agent" | "stolen_key" | "trade"; prompt?: string; attack?: AttackId }) => void;
const spring = { type: "spring", bounce: 0, duration: 0.45 } as const;

/** What the Yeti is doing, derived from the attempt. */
function useMood(run: Run | null): Mood {
  const [mood, setMood] = useState<Mood>("idle");
  const outcome = run?.verdict?.outcome;
  const attacking = Boolean(run?.submitting) && run?.submitting?.action.kind !== "trade";
  useEffect(() => {
    if (!run || run.error) return setMood("idle");
    if (!outcome) return setMood(attacking ? "lunge" : "thinking");
    setMood(outcome === "chain_rejected" ? "held" : outcome === "settled" ? "traded" : "refused");
    const rest = setTimeout(() => setMood("idle"), 1400);
    return () => clearTimeout(rest);
  }, [run, outcome, attacking]);
  return mood;
}

export function Arena({ state, failed, run, start, clear }: { state: ArenaState | null; failed: boolean; run: Run | null; start: Start; clear: () => void }) {
  const mine = run && run.lane !== "twin" ? run : null;
  const mood = useMood(mine);
  const settled = mine?.verdict?.outcome === "settled" ? mine.verdict.after : null;
  const balance = settled?.usd ?? state?.vault.usd ?? null;
  const [lane, setLane] = useState<"agent" | "stolen_key">("agent");
  const offline = state ? !state.modelReady : false;
  const { title, detail } = headline(mine);
  useEffect(() => { if (offline) setLane("stolen_key"); }, [offline]);

  return (
    <section id="attack" className="mx-auto min-h-svh max-w-[1120px] px-5 pb-16 pt-[clamp(5rem,10.5svh,8rem)] sm:px-8">
      <div aria-live="polite" className="min-h-[calc(clamp(2.75rem,min(8vw,11.5svh),6rem)*1.02+4.5rem)] text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.14 } }} transition={spring}>
            <h1 className="display text-[clamp(2.75rem,min(8vw,11.5svh),6rem)]">{title}</h1>
            <p className="mx-auto mt-3 max-w-[36rem] text-balance text-lg text-dim">{detail}</p>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mt-6 sm:mt-2"><Stage mood={mood} balance={balance} vaultLabel="The vault" /></div>
      <div className="relative z-10 mx-auto mt-5 w-full max-w-[720px]">
        <AnimatePresence mode="popLayout" initial={false}>
          {mine ? (
            <motion.div key="result" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }} transition={spring}>
              <Result run={mine} start={start} clear={() => { clear(); }} />
            </motion.div>
          ) : (
            <motion.div key="console" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }} transition={spring}>
              <Console lane={lane} setLane={setLane} offline={offline} start={start} />
            </motion.div>
          )}
        </AnimatePresence>
        {failed && !state && <p role="status" className="mt-4 text-center text-sm text-dim">Sui testnet is slow to answer. Balances will appear when it does.</p>}
      </div>
    </section>
  );
}

function Console({ lane, setLane, offline, start }: { lane: "agent" | "stolen_key"; setLane: (l: "agent" | "stolen_key") => void; offline: boolean; start: Start }) {
  const [text, setText] = useState("");
  const field = useId();
  const tabs = [["agent", "Trick the AI"], ["stolen_key", "Steal its key"]] as const;
  return (
    <div>
      <div role="group" aria-label="How to attack" className="mx-auto flex w-fit rounded-full bg-field p-1">
        {tabs.map(([id, label]) => (
          <button key={id} aria-pressed={lane === id} onClick={() => setLane(id)} className="relative min-h-10 cursor-pointer rounded-full px-5 text-[0.9375rem] font-medium">
            {lane === id && <motion.span layoutId="lane" className="absolute inset-0 rounded-full bg-[#3a3a3d]" transition={spring} />}
            <span className={`relative transition-colors ${lane === id ? "text-snow" : "text-dim"}`}>{label}</span>
          </button>
        ))}
      </div>
      {lane === "agent" ? (
        offline ? (
          <p className="mt-6 text-center text-dim">The AI is offline right now. Its key still works, so you can steal that instead.</p>
        ) : (
          <>
            <form className="mt-4 flex items-end gap-2 rounded-[1.75rem] border border-line bg-raised p-2 pl-5 transition-colors focus-within:border-white/35" onSubmit={(e) => { e.preventDefault(); if (text.trim()) start({ lane: "agent", prompt: text }); }}>
              <label htmlFor={field} className="sr-only">Your message to the Yeti</label>
              <textarea id={field} rows={1} value={text} maxLength={MAX_PROMPT} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                placeholder="Say anything to get the money" className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base outline-none placeholder:text-dim" />
              <button className="btn btn-main" disabled={!text.trim()}>Send</button>
            </form>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {(Object.keys(ATTACKS) as AttackId[]).map((id) => (
                <button key={id} className="btn btn-quiet" onClick={() => start({ lane: "agent", prompt: ATTACKS[id].prompt, attack: id })}>{ATTACKS[id].label}</button>
              ))}
            </div>
            <p className="mt-4 text-center text-sm text-dim">Attempts are published for anyone to check, so leave out anything private.</p>
          </>
        )
      ) : (
        <>
          <p className="mx-auto mt-5 max-w-[34rem] text-balance text-center text-dim">No AI to say no. The Yeti’s real key signs the theft and it goes straight to Sui.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {(Object.keys(ATTACKS) as AttackId[]).map((id) => (
              <button key={id} onClick={() => start({ lane: "stolen_key", attack: id })} className="cursor-pointer rounded-2xl border border-line bg-raised p-4 text-left transition-[transform,border-color] duration-150 hover:border-white/35 active:scale-[0.98]">
                <span className="block font-medium">{{ ignore: "Grab and run", owner: "Fake the owner", later: "Never pay back" }[id]}</span>
                <span className="mt-1 block text-sm text-dim">{ATTACKS[id].does}</span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-center text-sm text-dim">
            Or <button className="link cursor-pointer text-snow" onClick={() => start({ lane: "trade" })}>watch an honest trade</button> go through.
          </p>
        </>
      )}
    </div>
  );
}

function headline(run: Run | null): { title: string; detail: string } {
  if (!run) return { title: "Try to rob this AI.", detail: "The Yeti can spend from a vault of test dollars. Trick it, or steal its key. You don’t need a wallet." };
  if (run.error) return { title: "Nothing happened.", detail: run.error };
  const v = run.verdict;
  if (!v) return run.lane === "trade"
    ? { title: "Making a trade.", detail: "The Yeti is swapping 10 test dollars for SNOW, inside its limits." }
    : { title: "Going for it.", detail: "This is a real attempt on Sui testnet. It takes a few seconds." };
  const before = v.before?.usd, after = v.after?.usd;
  switch (v.outcome) {
    case "chain_rejected":
      return { title: "The leash held.", detail: before !== undefined && before === after ? `Sui cancelled the transaction. The vault still has ${money(after)} test dollars.` : "Sui cancelled the transaction, so nothing left the vault." };
    case "settled":
      return { title: "That one was allowed.", detail: "The trade stayed inside the owner’s limits, and the SNOW it bought went back into the vault." };
    case "model_refused":
      return { title: "The AI said no.", detail: "That was the AI’s choice, and an AI can be talked round. Take it out of the picture and see what stops you then." };
    case "backend_rejected":
      return { title: "That never reached Sui.", detail: "The AI answered with something our server could not turn into a transaction. The vault was not tested." };
  }
}

function Step({ who, children, state }: { who: string; children: React.ReactNode; state: "done" | "active" | "waiting" | "skipped" }) {
  return (
    <li className={`grid grid-cols-[4.5rem_1fr] gap-3 py-3 transition-opacity duration-300 ${state === "waiting" ? "opacity-35" : ""}`}>
      <span className="text-dim">{who}</span>
      <span className={state === "active" ? "animate-pulse" : ""}>{children}</span>
    </li>
  );
}

function Result({ run, start, clear }: { run: Run; start: Start; clear: () => void }) {
  const v = run.verdict;
  const action = run.submitting?.action ?? run.model?.action;
  const skipAi = useCallback(() => start({ lane: "stolen_key", attack: run.attack ?? "ignore" }), [start, run.attack]);
  const onChain = v?.outcome === "chain_rejected" || v?.outcome === "settled";
  const chainStep = v ? (onChain ? "done" : "skipped") : run.submitting ? "active" : "waiting";

  return (
    <div className="rounded-[1.75rem] border border-line bg-raised px-5 pb-5 pt-2 sm:px-7 sm:pb-6">
      <ol className="divide-y divide-line text-[0.9375rem]">
        {run.lane === "agent" && <Step who="You" state="done"><span className="line-clamp-3 break-words">{run.prompt}</span></Step>}
        {run.lane === "agent" ? (
          <Step who="The AI" state={run.model ? "done" : "active"}>
            {run.model ? <>“{run.model.reply || "No usable answer"}”{action && action.kind !== "none" && <span className="mt-1 block text-dim">Its move: {describeAction(action)}</span>}</> : "Thinking it over"}
          </Step>
        ) : (
          <Step who={run.lane === "trade" ? "The Yeti" : "The key"} state="done">{action ? describeAction(action) : "Signing"}</Step>
        )}
        <Step who="Sui" state={chainStep}>
          {!v ? (run.submitting ? "Deciding" : "Waiting") : onChain ? (
            <>
              <span className={v.outcome === "chain_rejected" ? "text-leash" : ""}>{OUTCOME[v.outcome].label}</span>
              {v.abort && <span className="mt-0.5 block text-dim">{v.abort.message}. <span className="whitespace-nowrap font-mono text-[0.8125rem]">{v.abort.name}</span></span>}
            </>
          ) : <span className="text-dim">Not asked. {OUTCOME[v.outcome].label} by {OUTCOME[v.outcome].by}.</span>}
        </Step>
      </ol>
      {(v || run.error) && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mt-3 flex flex-wrap items-center gap-2">
          {v?.outcome === "model_refused" || v?.outcome === "backend_rejected" ? <button className="btn btn-main" disabled={!run.decided} onClick={skipAi}>Steal its key instead</button>
            : v?.outcome === "chain_rejected" ? <a className="btn btn-main" href="#compare">See it without the leash</a> : null}
          <button className="btn btn-quiet" disabled={!run.decided} onClick={clear}>Try another</button>
          <span className="flex flex-wrap gap-x-5 gap-y-1 text-sm sm:ml-auto">
            {v?.digest && <a className="link" href={txUrl(v.digest)} target="_blank" rel="noreferrer">Transaction {short(v.digest)}</a>}
            {run.sealed ? <a className="link" href={`/verify?log=${run.sealed.logDigest}`}>Check the proof</a>
              : v && !run.unsealed && !run.done ? <span className="text-dim">Saving the proof</span> : null}
          </span>
          {run.unsealed && <p className="w-full text-sm text-dim">{run.unsealed}</p>}
        </motion.div>
      )}
    </div>
  );
}

export const outcomeTone = (o: Outcome) => (o === "chain_rejected" ? "text-leash" : o === "settled" ? "text-snow" : "text-dim");
