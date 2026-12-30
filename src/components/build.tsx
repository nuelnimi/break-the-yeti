"use client";
import { useState } from "react";
import D from "@/lib/deployment.json";
import { objectUrl, REPO } from "@/lib/format";
import { Wordmark } from "./chrome";

const CODE = `const [coin, receipt] = tx.moveCall({
  target: \`\${LEASH}::leash::begin_trade\`,
  typeArguments: [In, Out],
  arguments: [vault, agentCap, amount, clock],
});

const bought = yourSwap(tx, coin);   // any exchange

tx.moveCall({
  target: \`\${LEASH}::leash::finish_trade\`,
  typeArguments: [In, Out],
  arguments: [vault, receipt, bought, unused],
});`;

export function Build() {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(D.leashPackage); setCopied("yes"); } catch { setCopied("no"); }
    setTimeout(() => setCopied(null), 1800);
  };
  return (
    <section id="build" className="border-t border-line">
      <div className="mx-auto grid max-w-[1120px] gap-12 px-5 py-28 sm:px-8 sm:py-36 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
        <div>
          <h2 className="display text-[clamp(2.25rem,5vw,4rem)]">Leash your own agent</h2>
          <p className="mt-5 max-w-[30rem] text-lg text-dim">Put your agent’s swap between two calls. Give it the agent pass, keep the owner pass, and it can never spend past the limits you set.</p>
          <div className="mt-8 flex flex-wrap gap-2">
            <a className="btn btn-main" href={`${REPO}#leash-your-own-agent`} target="_blank" rel="noreferrer">Read the guide</a>
            <button className="btn btn-quiet" onClick={copy}><span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Copy failed" : "Copy package ID"}</span></button>
          </div>
          <a className="link mt-6 block break-all font-mono text-[0.8125rem] text-dim" href={objectUrl(D.leashPackage)} target="_blank" rel="noreferrer">{D.leashPackage}</a>
        </div>
        <pre tabIndex={0} aria-label="TypeScript example" className="overflow-x-auto rounded-3xl border border-line bg-raised p-6 font-mono text-[0.8125rem] leading-relaxed sm:p-8"><code>{CODE}</code></pre>
      </div>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 pb-32 pt-10 text-sm text-dim sm:px-8">
          <Wordmark />
          <p>Sui testnet only. Mock coins with no value. Built for CLAY Hackathon III.</p>
        </div>
      </footer>
    </section>
  );
}
