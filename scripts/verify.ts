/** Checks an attempt from the command line, without the website. Usage: pnpm verify <log transaction digest> */
import { hashRecord, verifyAttempt } from "../src/lib/verify";

const digest = process.argv[2];
if (!digest) {
  console.error("Usage: pnpm verify <log transaction digest>");
  process.exit(2);
}
try {
  const r = await verifyAttempt(digest);
  const altered = await hashRecord({ ...r.record, outcome: r.record.outcome === "settled" ? "chain_rejected" : "settled" });
  const rows: [boolean, string][] = [
    [r.intact, `record matches the hash on Sui (${r.committed.slice(0, 16)}…)`],
    [r.consistent, `its verdict matches the log entry (${r.record.outcome})`],
    [r.chain !== "mismatch", { aborted: "Sui confirms the transaction was rejected", settled: "Sui confirms the trade settled", none: "the attempt never reached Sui, so only the backend vouches for it", mismatch: "Sui's own result is different" }[r.chain]],
    [altered !== r.committed, "an altered copy of the record fails the same check"],
  ];
  console.log(`Attempt ${r.number}, ${r.record.at}, ${r.record.digest || "no transaction"}`);
  for (const [ok, text] of rows) console.log(ok ? "  pass " : "  FAIL ", text);
  process.exit(rows.every(([ok]) => ok) ? 0 : 1);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
