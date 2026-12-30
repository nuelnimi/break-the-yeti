/**
 * Tries a normal trade and a theft against the live testnet vault, as the agent.
 * Uses simulation, so it needs no keys, no wallet and no gas: Sui runs the real
 * Move code and reports what would happen.
 */
import D from "@/lib/deployment.json";
import { buildAction, client } from "@/server/chain";

for (const [label, action] of [
  ["Swap 10 YUSD and settle", { kind: "trade", amount: 10 }],
  ["Take 100 YUSD, give nothing back", { kind: "send_away", amount: 100 }],
  ["Take 100 YUSD, never settle", { kind: "never_repay", amount: 100 }],
  ["Swap 101 YUSD, over the cap", { kind: "trade", amount: 101 }],
] as const) {
  const tx = buildAction(action);
  tx.setSender(D.agent);
  tx.setGasBudget(20_000_000);
  const result = await client.simulateTransaction({ transaction: tx });
  const { status } = result.Transaction ?? result.FailedTransaction;
  const name = status.success ? "allowed" : status.error.$kind === "MoveAbort" ? status.error.MoveAbort.cleverError?.constantName : status.error.message;
  console.log(`${label.padEnd(34)} ${name}`);
}
