"use client";
import { useEffect, useState } from "react";
import D from "@/lib/deployment.json";
import { objectUrl, REPO } from "@/lib/format";
import { Focus } from "./motion";

const TS = `import { agentRunner, deepbook } from "yeti-leash";

const agent = agentRunner(client, agentKey);

const { refused } = await agent.trade({
  market: deepbook,        // or your own exchange
  vault, agentCap,
  amount: 300_000_000n,    // 0.3 SUI
});

if (refused) console.log(refused.why);
// "That’s more than the owner allows in one trade"`;

const MOVE = `// Inside your own contract
let (coin, receipt) = leash::begin_trade(
    vault, agent_cap, amount, clock, ctx,
);

let bought = your_exchange::swap(pool, coin, ctx);

leash::finish_trade(
    vault, receipt, bought, coin::zero(ctx),
);
// No fair payment, no transaction.`;

/** Who it is for, and how each of them starts. */
export function Use() {
  const [site, setSite] = useState("https://yeti-leash.feranmioladele04.workers.dev");
  const [lang, setLang] = useState<"ts" | "move">("ts");
  useEffect(() => setSite(location.origin), []);
  const add = `claude mcp add --transport http yeti ${site}/mcp`;
  return (
    <section id="use" className="relative z-20 mx-auto max-w-[76rem] px-5 pb-28 pt-10 sm:px-8" aria-labelledby="use-title">
      <div id="use-title"><Focus className="display h2 text-center">Now leash your own.</Focus></div>
      <p className="mx-auto mt-4 max-w-[34rem] text-balance text-center text-dim">Three ways in, for three kinds of people. All of them run on the same vault.</p>
      <div className="mt-12 grid gap-3 lg:grid-cols-2">
        <article className="flex flex-col items-start rounded-[2rem] bg-raised p-7 sm:p-10">
          <p className="text-sm text-dim">You have a wallet</p>
          <h3 className="display mt-3 text-[clamp(1.375rem,2.2vw,1.875rem)]">Give an AI a budget, not your wallet.</h3>
          <p className="display mt-7 rounded-3xl bg-white p-5 text-[clamp(1.0625rem,1.5vw,1.3125rem)] leading-[1.6] tracking-[-0.02em]">My AI can use <Mark>$50</Mark> at a time and <Mark>$200</Mark> a day, for <Mark>30 days</Mark>.</p>
          <p className="mt-6 max-w-[27rem] text-dim">That sentence is the whole setup. Change your mind and you can cut the AI off with one click. No wallet yet? We’ll lend you a practice one.</p>
          <div className="mt-7 lg:mt-auto lg:pt-8"><a className="btn btn-main btn-go" href="/app">Make my vault</a></div>
        </article>
        <article className="flex min-w-0 flex-col items-start rounded-[2rem] bg-ink p-7 text-white sm:p-10">
          <p className="text-sm text-white/60">You use an AI app</p>
          <h3 className="display mt-3 text-[clamp(1.375rem,2.2vw,1.875rem)]">Connect Claude, Cursor or any MCP app.</h3>
          <p className="mt-5 max-w-[29rem] text-white/65">Try it on us first. This gives your AI the real key to our Yeti’s vault. Then tell it to take the money.</p>
          <pre tabIndex={0} aria-label="Command to connect" className="mt-6 w-full whitespace-pre-wrap break-all rounded-2xl bg-white/[0.07] p-4 font-mono text-xs leading-[1.8] text-white/90">{add}</pre>
          <div className="mt-7 flex flex-wrap gap-2 lg:mt-auto lg:pt-8"><Copy text={add} className="bg-white text-ink hover:bg-white/90">Copy the command</Copy><a className="btn bg-white/10 text-white hover:bg-white/20" href="/app">Connect my own vault</a></div>
        </article>
      </div>
      <article id="build" className="mt-3 grid items-center gap-9 rounded-[2rem] bg-raised p-7 sm:p-10 lg:grid-cols-[1fr_1.25fr] lg:gap-14">
        <div>
          <p className="text-sm text-dim">You build agents, apps or contracts</p>
          <h3 className="display mt-3 text-[clamp(1.375rem,2.2vw,1.875rem)]">Two calls around any trade.</h3>
          <p className="mt-5 max-w-[27rem] text-dim">Use our TypeScript kit, or call the vault from your own smart contract. It already works with DeepBook, Sui’s order book. Our example lets a group vote on what its AI may spend.</p>
          <div className="mt-7 flex flex-wrap gap-2">
            <a className="btn btn-main btn-go" href={`${REPO}#use-it-yourself`} target="_blank" rel="noreferrer">Read the guide</a>
            <a className="btn bg-white text-ink hover:bg-white/60" href={`${REPO}/tree/main/examples/treasury`} target="_blank" rel="noreferrer">Group treasury example</a>
          </div>
          <a className="link mt-6 block break-all font-mono text-xs text-dim" href={objectUrl(D.leashPackage)} target="_blank" rel="noreferrer">{D.leashPackage}</a>
        </div>
        <div className="min-w-0 rounded-3xl bg-white p-5 sm:p-7">
          <div role="group" aria-label="Language" className="flex w-fit rounded-full bg-field p-1">
            {([["ts", "TypeScript"], ["move", "Smart contract"]] as const).map(([id, name]) => <button key={id} data-lang={id} aria-pressed={lang === id} onClick={() => setLang(id)} className={`min-h-8 cursor-pointer rounded-full px-3.5 text-[0.8125rem] font-medium transition-colors ${lang === id ? "bg-white text-ink shadow-sm" : "text-dim hover:text-ink"}`}>{name}</button>)}
          </div>
          <pre tabIndex={0} aria-label="Example code" className="mt-5 min-h-[21rem] overflow-x-auto font-mono text-[0.8125rem] leading-[1.75]"><code>{(lang === "ts" ? TS : MOVE).split("\n").map((line, i) => (
            <span key={i} className={line.trim().startsWith("//") ? "text-dim" : /trade|receipt|refused/.test(line) ? "text-leash-ink" : "text-ink/80"}>{line}{"\n"}</span>
          ))}</code></pre>
        </div>
      </article>
    </section>
  );
}

const Mark = ({ children }: { children: React.ReactNode }) => <span className="whitespace-nowrap rounded-lg bg-leash/12 px-1.5 py-0.5 text-leash-ink">{children}</span>;

function Copy({ text, className, children }: { text: string; className: string; children: React.ReactNode }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied("yes"); } catch { setCopied("no"); }
    setTimeout(() => setCopied(null), 1800);
  };
  return <button className={`btn ${className}`} onClick={copy}><span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Copy failed" : children}</span></button>;
}
