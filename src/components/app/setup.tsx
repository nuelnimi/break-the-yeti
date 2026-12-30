"use client";
import { useEffect, useState } from "react";
import { AGENT_START, createVault, deepbook, fuel, practice, practiceMoney, quote, rateFor, show, type Market } from "yeti-leash";
import { newAgent } from "./use-vault";
import { client, FAUCET, trouble, type Session } from "./use-wallet";

type Plan = { put: number; each: number; day: number; days: number; keep: number };
const CHOICES: Record<string, { put: number[]; each: number[]; day: number[]; start: Plan }> = {
  practice: { put: [100, 500, 1000], each: [10, 25, 50, 100], day: [50, 100, 200, 500], start: { put: 1000, each: 50, day: 200, days: 30, keep: 95 } },
  // DeepBook sells DEEP ten at a time, so tiny trades don't fill.
  deepbook: { put: [0.3, 0.5, 1, 2, 5], each: [0.3, 0.5, 1], day: [0.3, 0.5, 1, 2], start: { put: 0.5, each: 0.3, day: 0.5, days: 30, keep: 95 } },
};
const raw = (n: number, m: Market) => BigInt(Math.round(n * 10 ** m.in.decimals));

/** The owner's whole policy as one sentence they can edit. */
export function Setup({ session, onMade, onBack }: { session: Session; onMade: (vault: string) => void; onBack?: () => void }) {
  const [market, setMarket] = useState<Market>(practice);
  const [plan, setPlan] = useState(CHOICES.practice.start);
  const [price, setPrice] = useState<{ used: bigint; got: bigint } | null | "looking">("looking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const c = CHOICES[market.id], money = (n: number) => show(raw(n, market), market.in);
  const pick = (m: Market) => { setMarket(m); setPlan(CHOICES[m.id].start); setError(""); };
  const set = (key: keyof Plan) => (n: number) => setPlan((p) => {
    const next = { ...p, [key]: n };
    if (next.day < next.each) next[key === "day" ? "each" : "day"] = key === "day" ? Math.max(...c.each.filter((x) => x <= n)) : Math.min(...c.day.filter((x) => x >= n));
    return next;
  });

  useEffect(() => {
    let live = true;
    setPrice("looking");
    quote(client, market, raw(plan.each, market)).then((q) => live && setPrice(q)).catch(() => live && setPrice(null));
    return () => { live = false; };
  }, [market, plan.each]);

  const make = async () => {
    if (!price || price === "looking") return;
    setBusy(true); setError("");
    try {
      const agent = newAgent();
      const done = await session.send((tx) => {
        const deposit = market.id === "practice" ? practiceMoney(tx, plan.put) : tx.splitCoins(tx.gas, [raw(plan.put, market)])[0];
        createVault(tx, {
          market, money: deposit, agent, owner: session.address,
          limits: { maxPerTrade: raw(plan.each, market), dailyCap: raw(plan.day, market), minRate: rateFor(price.used, price.got, 100 - plan.keep), expiresAt: Date.now() + plan.days * 86_400_000 },
        });
        fuel(tx, tx.splitCoins(tx.gas, [AGENT_START])[0], agent);
      });
      onMade(done.effects.changedObjects.find((o) => o.idOperation === "Created" && done.objectTypes[o.objectId]?.includes("::leash::Vault<"))!.objectId);
    } catch (e) { setError(trouble(e)); setBusy(false); }
  };

  return (
    <section aria-labelledby="setup" className="relative rounded-[2rem] bg-white p-6 shadow-[0_18px_60px_rgb(40_80_130/0.12)] sm:p-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="setup" className="font-medium">Set the rules</h2>
        <div role="group" aria-label="What to trade with" className="flex rounded-full bg-field p-1">
          {[practice, deepbook].map((m) => (
            <button key={m.id} data-market={m.id} aria-pressed={market.id === m.id} onClick={() => pick(m)} className={`min-h-9 cursor-pointer whitespace-nowrap rounded-full px-3 text-[0.8125rem] font-medium transition-colors sm:px-4 sm:text-sm ${market.id === m.id ? "bg-white text-ink shadow-sm" : "text-dim hover:text-ink"}`}>{m.id === "practice" ? "Practice money" : "Test SUI on DeepBook"}</button>
          ))}
        </div>
      </div>
      <p className="display mt-8 text-[clamp(1.375rem,2.7vw,2.125rem)] leading-[1.55] tracking-[-0.025em]">
        Put in <Blank name="Amount to put in" value={plan.put} options={c.put} show={money} set={set("put")} end="." />{" "}
        My AI can use <Blank name="Most per trade" value={plan.each} options={c.each} show={money} set={set("each")} /> at a time
        and <Blank name="Most per day" value={plan.day} options={c.day} show={money} set={set("day")} /> a day,
        for <Blank name="Days" value={plan.days} options={[1, 7, 30, 90]} show={(n) => (n === 1 ? "1 day" : `${n} days`)} set={set("days")} end="." />{" "}
        Every trade must bring back at least <Blank name="Least it must bring back" value={plan.keep} options={[90, 95, 98]} show={(n) => `${n}%`} set={set("keep")} /> of today’s price.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button data-do="make" className="btn btn-main btn-go" disabled={busy || !price || price === "looking"} onClick={make}>{busy ? (session.practice ? "Making it on Sui" : "Check your wallet") : "Make my vault"}</button>
        {onBack && !busy && <button className="link cursor-pointer text-sm" onClick={onBack}>Back to my vault</button>}
        <p aria-live="polite" className="text-sm text-dim">
          {error ? <span className="text-ink">{error} {/testnet SUI|used up/.test(error) && <a className="link" href={FAUCET(session.address)} target="_blank" rel="noreferrer">Get some free</a>}</span>
            : price === "looking" ? "Checking today’s price" : !price ? "DeepBook’s testnet has nothing for sale at that size right now. Try a bigger trade, or practice money."
            : `Today, ${show(price.used, market.in)} buys ${show(price.got, market.out)}${market.id === "practice" ? ", both pretend coins" : " on DeepBook, a real exchange"}.`}
        </p>
      </div>
    </section>
  );
}

/** A choice that reads as part of the sentence. */
function Blank({ name, value, options, show, set, end }: { name: string; value: number; options: number[]; show: (n: number) => string; set: (n: number) => void; end?: string }) {
  return (
    <span className="whitespace-nowrap"><span className="relative inline-block whitespace-nowrap rounded-xl bg-leash/12 px-2.5 leading-[1.25] text-leash-ink transition-colors focus-within:ring-2 focus-within:ring-leash hover:bg-leash/20">
      {show(value)}<svg aria-hidden="true" viewBox="0 0 12 12" className="ml-1.5 inline size-[0.45em] align-middle" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4l4 4 4-4" /></svg>
      <select aria-label={name} value={value} onChange={(e) => set(Number(e.target.value))} className="absolute inset-0 w-full cursor-pointer text-base opacity-0">
        {options.map((o) => <option key={o} value={o}>{show(o)}</option>)}
      </select>
    </span>{end}</span>
  );
}
