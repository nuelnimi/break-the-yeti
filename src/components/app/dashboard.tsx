"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { AGENT_START, cutOff, fuel, giveAgent, setLimits, show, withdraw, zero, type Refusal, type Swap } from "yeti-leash";
import { short, txUrl } from "@/lib/format";
import { newAgent, type Agent, type Item, type Mine } from "./use-vault";
import { FAUCET, trouble, type Session } from "./use-wallet";

type Try = "trade" | "steal" | "over";
type Said = { ok: boolean; title: string; why: string; digest: string };

export function Dashboard({ session, vault: v, agent, items, look }: { session: Session; vault: Mine; agent: Agent | null; items: Item[] | null; look: () => Promise<void> }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [said, setSaid] = useState<Said | null>(null);
  const m = v.market, o = { market: m, vault: v.id, ownerCap: v.ownerCap };
  const active = Boolean(v.agentCap), over = v.limits.expiresAt < Date.now(), empty = v.in === 0n && v.out === 0n;
  const left = v.limits.dailyCap > v.spentToday ? v.limits.dailyCap - v.spentToday : 0n;
  const used = Number((v.spentToday * 1000n) / (v.limits.dailyCap || 1n)) / 10;
  const day = { day: "numeric", month: "long" } as const;

  const act = async (name: string, work: () => Promise<unknown>) => {
    setBusy(name); setError("");
    try { await work(); await look(); } catch (e) { setError(trouble(e)); }
    setBusy("");
  };
  const connectAi = () => act("connect", async () => {
    const address = newAgent();
    await session.send((tx) => { giveAgent(tx, o, address); fuel(tx, tx.splitCoins(tx.gas, [AGENT_START])[0], address); });
    setSaid(null);
  });

  /** Uses the AI's real key, so what happens here is what would happen to the AI. */
  const attempt = (kind: Try) => act(kind, async () => {
    if (!agent) return;
    setSaid(null);
    const each = v.limits.maxPerTrade;
    const keep: Swap = (tx, coin) => { tx.transferObjects([coin], agent.runner.address); return { bought: zero(tx, m.out.type) }; };
    const amount = kind === "over" ? each * 2n : each;
    const { digest, refused } = await agent.runner.trade({ market: m, vault: v.id, agentCap: agent.agentCap, amount }, kind === "steal" ? keep : m.swap);
    setSaid(verdict(kind, refused, digest));
  });
  const verdict = (kind: Try, refused: Refusal | null, digest: string): Said =>
    refused ? { ok: false, title: kind === "trade" ? "Sui cancelled that trade." : "Sui said no. Your money never left.", why: `${refused.why}.`, digest }
      : { ok: true, title: "Traded.", why: "What it bought went straight back into your vault.", digest };

  return (
    <div className="grid gap-3">
      <section aria-label="Your vault" className="relative rounded-[2rem] bg-white p-6 shadow-[0_18px_60px_rgb(40_80_130/0.12)] sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-7">
          <div>
            <p className="text-sm text-dim">In your vault</p>
            <p className="num mt-2 text-[clamp(2.5rem,5vw,4rem)] font-medium leading-none" data-balance>{show(v.in, m.in)}</p>
            <p className="mt-3 text-dim">and {show(v.out, m.out)} it bought</p>
          </div>
          <div className="w-full max-w-[22rem] pt-1">
            <div className="flex justify-between text-sm"><span className="text-dim">Your AI’s budget today</span><span data-left>{active ? `${show(left, m.in)} left` : "Stopped"}</span></div>
            <div role="meter" aria-label="Used today" aria-valuemin={0} aria-valuemax={100} aria-valuenow={used} className="mt-3 h-2 overflow-hidden rounded-full bg-field">
              <div className={`h-full rounded-full transition-[width] duration-700 ease-out-soft ${active ? "bg-leash" : "bg-ink/25"}`} style={{ width: `${active ? Math.max(100 - used, 0) : 100}%` }} />
            </div>
            <p className="mt-3 text-sm text-dim">{show(v.limits.maxPerTrade, m.in)} at a time, {show(v.limits.dailyCap, m.in)} a day, {over ? "and its time has run out" : `until ${new Date(v.limits.expiresAt).toLocaleDateString("en-GB", day)}`}.</p>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-2">
          {active
            ? <button data-do="cut" className="btn bg-leash text-[#180700] hover:bg-[#ff7a2b]" disabled={Boolean(busy)} onClick={() => act("cut", async () => { await session.send((tx) => cutOff(tx, o)); setSaid(null); })}>{busy === "cut" ? "Cutting it off" : "Cut the AI off"}</button>
            : <button data-do="reconnect" className="btn btn-main" disabled={Boolean(busy)} onClick={connectAi}>{busy === "connect" ? "Making a new key" : "Give an AI a new key"}</button>}
          <button data-do="halve" className="btn btn-quiet" disabled={Boolean(busy)} onClick={() => act("halve", () => session.send((tx) => setLimits(tx, o, { ...v.limits, maxPerTrade: v.limits.maxPerTrade / 2n, dailyCap: v.limits.dailyCap / 2n })))}>{busy === "halve" ? "Changing" : "Halve its limits"}</button>
          <button data-do="out" className="btn btn-quiet" disabled={Boolean(busy) || empty} onClick={() => act("out", () => session.send((tx) => withdraw(tx, o, v, session.address)))}>{busy === "out" ? "Taking it out" : "Take my money out"}</button>
        </div>
        {error && <p role="alert" className="mt-4 text-sm">{error} {/testnet SUI|used up/.test(error) && <a className="link" href={FAUCET(session.address)} target="_blank" rel="noreferrer">Get some free</a>}</p>}
      </section>

      {active && (
        <div className="grid gap-3 lg:grid-cols-2">
          <section aria-labelledby="test" className="flex flex-col rounded-[2rem] bg-raised p-6 sm:p-8">
            <h2 id="test" className="font-medium">Don’t trust it. Test it.</h2>
            <p className="mt-2 text-sm text-dim">{agent ? "Act as your own AI, with its real key." : "This browser doesn’t hold this AI’s key. Give it a new one to test here."}</p>
            {agent ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {([["steal", `Steal ${show(v.limits.maxPerTrade, m.in)}`], ["over", `Use ${show(v.limits.maxPerTrade * 2n, m.in)} at once`], ["trade", "Make a fair trade"]] as const).map(([kind, words]) => (
                  <button key={kind} data-do={kind} className={`btn ${kind === "steal" ? "btn-main btn-go" : "bg-white text-ink hover:bg-white/60"}`} disabled={Boolean(busy)} onClick={() => attempt(kind)}>{busy === kind ? "Asking Sui" : words}</button>
                ))}
              </div>
            ) : <button className="btn btn-main mt-5 w-fit" disabled={Boolean(busy)} onClick={connectAi}>{busy === "connect" ? "Making a new key" : "Give it a new key"}</button>}
            <div aria-live="polite" className="mt-auto min-h-[6.5rem] pt-7">
              <AnimatePresence mode="wait">
                {said && (
                  <motion.div key={said.digest} data-said initial={{ opacity: 0, y: 10, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0 }}>
                    <p className="display text-[clamp(1.25rem,2vw,1.625rem)]">{said.title}</p>
                    <p className="mt-2 text-sm text-dim">{said.why} <a className="link whitespace-nowrap text-ink" href={txUrl(said.digest)} target="_blank" rel="noreferrer">See it on Sui</a></p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
          <Connect agent={agent} />
        </div>
      )}

      <section aria-labelledby="history" className="rounded-[2rem] bg-raised p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="history" className="font-medium">Everything that touched it</h2>
          <p className="text-sm text-dim">Read from Sui, not from us. <a className="link" href={`https://suiscan.xyz/testnet/object/${v.id}`} target="_blank" rel="noreferrer">Vault {short(v.id)}</a></p>
        </div>
        <ol className="mt-4 divide-y divide-line" data-history>
          {!items && <li className="py-4 text-sm text-dim">Reading Sui</li>}
          {items?.map((i) => (
            <li key={i.digest} className="grid grid-cols-[3.25rem_1fr_auto] items-baseline gap-x-3 py-3 text-[0.9375rem]">
              <span className="text-sm text-dim">{i.by === "you" ? "You" : "AI"}</span>
              <span className={i.ok ? "" : "text-leash-ink"}>{i.what}{i.why && <span className="text-dim">. {i.why}.</span>}</span>
              <a className="link text-sm text-dim" href={txUrl(i.digest)} target="_blank" rel="noreferrer"><Ago at={i.at} /></a>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Ago({ at }: { at: number }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t); }, []);
  const s = Math.max(0, (Date.now() - at) / 1000);
  return <time dateTime={new Date(at).toISOString()}>{s < 60 ? "Just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86_400 ? `${Math.floor(s / 3600)} h ago` : new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</time>;
}

/** How to hand the key to a real AI app. The key shows as dots, and Copy has all of it. */
function Connect({ agent }: { agent: Agent | null }) {
  const [app, setApp] = useState<"claude" | "json" | "code">("claude");
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const kit = `${typeof location === "undefined" ? "" : location.origin}/yeti-leash.tgz`;
  const words = (key: string) => ({
    claude: `claude mcp add yeti-leash \\\n  -e YETI_AGENT_KEY=${key} \\\n  -- npx -y ${kit}`,
    json: JSON.stringify({ mcpServers: { "yeti-leash": { command: "npx", args: ["-y", kit], env: { YETI_AGENT_KEY: key } } } }, null, 2),
    code: `npm install ${kit} @mysten/sui\n\nYETI_AGENT_KEY=${key}\n\nconst agent = agentRunner(client, key);\nawait agent.trade({ market, vault, agentCap, amount });`,
  })[app];
  const copy = async () => {
    try { await navigator.clipboard.writeText(words(agent!.secret)); setCopied("yes"); } catch { setCopied("no"); }
    setTimeout(() => setCopied(null), 1800);
  };
  return (
    <section aria-labelledby="connect" className="flex min-w-0 flex-col rounded-[2rem] bg-ink p-6 text-white sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="connect" className="font-medium">Connect your AI</h2>
        <div role="group" aria-label="Where your AI lives" className="flex rounded-full bg-white/10 p-1">
          {([["claude", "Claude Code"], ["json", "Cursor and others"], ["code", "Your code"]] as const).map(([id, name]) => (
            <button key={id} data-app={id} aria-pressed={app === id} onClick={() => setApp(id)} className={`min-h-8 cursor-pointer whitespace-nowrap rounded-full px-2.5 text-xs sm:px-3 sm:text-[0.8125rem] font-medium transition-colors ${app === id ? "bg-white text-ink" : "text-white/70 hover:text-white"}`}>{name}</button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-white/65">{{ claude: "Run this once. Then ask it to trade for you.", json: "Add this to your app’s MCP settings.", code: "For an agent you’re building yourself." }[app]}</p>
      <pre tabIndex={0} className="mt-5 min-h-[9.5rem] flex-1 overflow-x-auto rounded-2xl bg-white/[0.07] p-4 font-mono text-xs leading-[1.75] text-white/90">{words("suiprivkey••••••••")}</pre>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button data-do="copy" className="btn bg-white text-ink hover:bg-white/90" disabled={!agent} onClick={copy}><span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Copy failed" : "Copy with the key"}</span></button>
        <p className="max-w-[19rem] text-[0.8125rem] leading-snug text-white/65">This key can only trade inside your limits. It can’t take money out or change the rules.</p>
      </div>
    </section>
  );
}
