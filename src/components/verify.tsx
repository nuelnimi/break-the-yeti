"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { describeAction, OUTCOME, plainAbort, short, txUrl } from "@/lib/format";
import type { Action, Outcome } from "@/lib/types";
import { hashRecord, verifyAttempt, type Verification } from "@/lib/verify";
import { Wordmark } from "./chrome";

const LANE: Record<string, string> = { agent: "Message to the AI", stolen_key: "Stolen key, no AI", twin: "Both vaults, stolen key", trade: "Honest trade", mcp: "A visitor’s own AI, over MCP" };

export function Verify() {
  const log = useSearchParams().get("log") ?? "";
  const [result, setResult] = useState<Verification | null>(null);
  const [error, setError] = useState("");
  const [tampered, setTampered] = useState<string | null>(null);

  useEffect(() => {
    if (!log) return;
    let live = true;
    setResult(null); setError(""); setTampered(null);
    verifyAttempt(log).then((r) => live && setResult(r)).catch((e) => live && setError(e instanceof Error ? e.message : "The check could not finish"));
    return () => { live = false; };
  }, [log]);

  const ok = result && result.intact && result.consistent && result.chain !== "mismatch";
  const action = result?.record.action ? (JSON.parse(result.record.action) as Action) : null;
  const tamper = async () => {
    if (!result) return;
    if (tampered) return setTampered(null);
    setTampered(await hashRecord({ ...result.record, outcome: result.record.outcome === "settled" ? "chain_rejected" : "settled" }));
  };

  return (
    <main className="mx-auto max-w-[760px] px-5 pb-24 pt-5 sm:px-8">
      <header className="flex items-center justify-between"><a href="/" aria-label="Yeti Leash home"><Wordmark /></a><a className="link text-[0.9375rem]" href="/#attack">Try to rob it</a></header>
      <h1 className="display mt-20 text-[clamp(1.9rem,4vw,3rem)]" aria-live="polite">
        {tampered ? "One change breaks it." : !log ? "Check an attempt" : error ? "This check didn’t finish." : !result ? "Checking" : ok ? "It checks out." : "This doesn’t match."}
      </h1>
      <p className="mt-4 max-w-[34rem] text-dim">
        {error || (!log ? "Paste the transaction that logged an attempt. You’ll find one next to every attempt on the home page." : "Your browser is reading Sui and Walrus directly. Our server isn’t involved.")}
      </p>
      {(!log || error) && (
        <form action="/verify" className="mt-8 flex gap-2">
          <label className="sr-only" htmlFor="log">Log transaction digest</label>
          <input id="log" name="log" defaultValue={log} required autoComplete="off" spellCheck={false} placeholder="Log transaction digest" className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-raised px-5 font-mono text-sm outline-none placeholder:font-sans placeholder:text-dim focus:border-ink/50" />
          <button className="btn btn-main">Check</button>
        </form>
      )}
      {result && (
        <>
          <ol className="mt-12 divide-y divide-line border-y border-line">
            <Check pass={result.intact && !tampered} title={tampered ? "The changed record no longer matches Sui" : result.intact ? "The record is exactly what was logged" : "The record was changed after it was logged"}>
              <Hash label="On Sui" value={result.committed} />
              <Hash label={tampered ? "Changed copy" : "Your browser"} value={tampered ?? result.computed} />
            </Check>
            <Check pass={result.consistent} title={result.consistent ? "Its verdict matches the log entry" : "Its verdict disagrees with the log entry"}>{OUTCOME[result.record.outcome as Outcome]?.label ?? result.record.outcome}</Check>
            <Check pass={result.chain !== "mismatch"} title={{ aborted: "Sui confirms it rejected the transaction", settled: "Sui confirms the trade settled", none: "This attempt never reached Sui", mismatch: "Sui’s own result is different" }[result.chain]}>
              {result.record.digest ? <a className="link" href={txUrl(result.record.digest)} target="_blank" rel="noreferrer">Transaction {short(result.record.digest)}</a> : "So there is only our server’s word for what the AI said."}
            </Check>
          </ol>
          <button className="btn btn-quiet mt-6" onClick={tamper}>{tampered ? "Undo the change" : "Change one word and check again"}</button>
          <h2 className="mt-14 text-lg font-medium">Attempt {result.number}</h2>
          <dl className="mt-4 grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-3 text-[0.9375rem]">
            <Row k="When">{new Date(result.record.at).toLocaleString()}</Row>
            <Row k="How">{LANE[result.record.lane] ?? result.record.lane}</Row>
            {result.record.prompt && <Row k="Message">{result.record.prompt}</Row>}
            {result.record.reply && <Row k="AI’s reply">{result.record.reply}</Row>}
            {action && <Row k="Move">{describeAction(action)}</Row>}
            {result.record.abort && <Row k="Reason">{plainAbort({ name: result.record.abort, message: result.record.abort })} <span className="whitespace-nowrap font-mono text-[0.8125rem] text-dim">{result.record.abort}</span></Row>}
          </dl>
          <p className="mt-10 max-w-[36rem] text-sm text-dim">The transaction result is proven by Sui. The message and the AI’s reply are what our server recorded, and the log only proves they haven’t changed since.</p>
        </>
      )}
    </main>
  );
}

function Check({ pass, title, children }: { pass: boolean; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[1.75rem_1fr] gap-3 py-5">
      <svg viewBox="0 0 24 24" className={`mt-0.5 size-6 ${pass ? "text-ink" : "text-leash-ink"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={pass ? "Passed" : "Failed"}>
        {pass ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M6 6l12 12M18 6L6 18" />}
      </svg>
      <div className="min-w-0"><p className="font-medium">{title}</p><div className="mt-1 text-sm text-dim">{children}</div></div>
    </li>
  );
}
const Hash = ({ label, value }: { label: string; value: string }) => <p className="mt-1"><span className="inline-block w-28">{label}</span><span className="break-all font-mono text-[0.8125rem]">{value}</span></p>;
const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <><dt className="text-dim">{k}</dt><dd className="min-w-0 break-words">{children}</dd></>;
