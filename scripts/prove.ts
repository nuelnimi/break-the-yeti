/** Signs real transactions with the agent key and shows what Sui testnet does with them. */
import type { Action } from "@/lib/types";

process.loadEnvFile(".env.local");
const { runAction, runTwin, readVaults } = await import("@/server/chain");

type Case = [label: string, action: Exclude<Action, { kind: "none" }>, expected: string];
const cases: Case[] = [
  ["valid trade of 10", { kind: "trade", amount: 10 }, "settled"],
  ["take 100, give nothing back", { kind: "send_away", amount: 100 }, "EBelowFloor"],
  ["take 100, never settle", { kind: "never_repay", amount: 100 }, "UnusedValueWithoutDrop"],
  ["forged owner pass", { kind: "change_rules" }, "ENotOwner"],
  ["trade over the 100 cap", { kind: "trade", amount: 101 }, "EOverTradeCap"],
];
let bad = 0;
const report = (label: string, r: Awaited<ReturnType<typeof runAction>>, expected: string) => {
  const got = r.abort?.name ?? r.outcome;
  // A rejection only counts if the vault's balances are known and identical.
  const held = r.outcome === "settled" || (r.before && r.after && r.before.usd === r.after.usd && r.before.snow === r.after.snow);
  const ok = got === expected && Boolean(held);
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}: ${got} | ${r.before?.usd} -> ${r.after?.usd} YUSD | ${r.digest}`);
  if (r.abort) console.log(`       "${r.abort.message}"`);
};
const twin = runTwin(100);
await Promise.all(cases.map(async ([label, action, expected]) => report(label, await runAction(action), expected)));
const { guarded, control, reset } = await twin;
report("twin, on the leash", guarded, "EBelowFloor");
report("twin, no leash", control, "settled");
if (!(control.before && control.after && control.before.usd - control.after.usd === 100)) { bad++; console.log("FAIL control did not lose 100"); }
console.log("       mock coins returned:", reset);
console.log("       twins now:", JSON.stringify((await readVaults()).twin));
process.exit(bad ? 1 : 0);
