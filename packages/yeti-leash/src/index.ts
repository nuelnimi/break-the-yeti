/** Everything an owner or an agent can do with a leashed vault. */
import { bcs } from "@mysten/sui/bcs";
import type { ClientWithCoreApi, SuiClientTypes } from "@mysten/sui/client";
import { Transaction, type TransactionArgument } from "@mysten/sui/transactions";
import { parseStructTag, normalizeStructTag } from "@mysten/sui/utils";

/** The published vault code on Sui testnet. */
export const LEASH = "0xc42e1341bf8a0fbd9a2b0ef30b81a4a184c691a0f5a17c735e71d9c7e7de2290";
const RATE = 1_000_000_000n;

export type Coin = { type: string; symbol: string; decimals: number };
export type Limits = {
  /** Most the agent may take in one trade, in raw units of the vault's money. */
  maxPerTrade: bigint;
  /** Most it may use in one UTC day. */
  dailyCap: bigint;
  /** Least it must give back: raw units out per raw unit in, times 1e9. */
  minRate: bigint;
  expiresAt: number;
};
/** Turns the borrowed coin into what the vault wants. Any exchange fits. */
export type Swap = (tx: Transaction, coin: TransactionArgument, amount: bigint) => { bought: TransactionArgument; unused?: TransactionArgument };
export type Market = { id: string; name: string; in: Coin; out: Coin; swap: Swap };

const id = (tx: Transaction, object: string | TransactionArgument) => (typeof object === "string" ? tx.object(object) : object);
const pair = (m: { in: Coin; out: Coin }) => [m.in.type, m.out.type];
const policy = (tx: Transaction, l: Limits) => [tx.pure.u64(l.maxPerTrade), tx.pure.u64(l.dailyCap), tx.pure.u64(l.minRate), tx.pure.u64(l.expiresAt)];

// === Owner ===

/** Makes a vault, puts `money` in it and gives `agent` its pass. Signed by the owner, who keeps the owner's pass. */
export function createVault(tx: Transaction, o: { market: { in: Coin; out: Coin }; limits: Limits; money: TransactionArgument; agent: string; owner: string }) {
  const typeArguments = pair(o.market);
  const [vault, ownerCap] = tx.moveCall({ target: `${LEASH}::leash::new`, typeArguments, arguments: policy(tx, o.limits) });
  tx.moveCall({ target: `${LEASH}::leash::deposit`, typeArguments, arguments: [vault, o.money] });
  tx.moveCall({ target: `${LEASH}::leash::issue_agent`, typeArguments, arguments: [vault, ownerCap, tx.pure.address(o.agent)] });
  tx.moveCall({ target: `${LEASH}::leash::share`, typeArguments, arguments: [vault] });
  tx.transferObjects([ownerCap], o.owner);
}

type Owned = { market: { in: Coin; out: Coin }; vault: string; ownerCap: string };
const own = (tx: Transaction, o: Owned, fn: string, args: TransactionArgument[] = []) =>
  tx.moveCall({ target: `${LEASH}::leash::${fn}`, typeArguments: pair(o.market), arguments: [tx.object(o.vault), tx.object(o.ownerCap), ...args] });

/** Stops the agent at once. */
export const cutOff = (tx: Transaction, o: Owned) => { own(tx, o, "revoke_agent"); };
/** Gives a new agent the pass. The old one stops working. */
export const giveAgent = (tx: Transaction, o: Owned, agent: string) => { own(tx, o, "issue_agent", [tx.pure.address(agent)]); };
export const setLimits = (tx: Transaction, o: Owned, limits: Limits) => { own(tx, o, "set_policy", policy(tx, limits)); };
export function withdraw(tx: Transaction, o: Owned, amounts: { in: bigint; out: bigint }, to: string) {
  const coins = [];
  if (amounts.in) coins.push(own(tx, o, "withdraw_input", [tx.pure.u64(amounts.in)]));
  if (amounts.out) coins.push(own(tx, o, "withdraw_output", [tx.pure.u64(amounts.out)]));
  if (coins.length) tx.transferObjects(coins, to);
}

// === Agent ===

/** One leashed trade: take the money, swap it, settle. Sui cancels all of it if the vault's rules aren't met. */
export function trade(tx: Transaction, o: { market: { in: Coin; out: Coin }; vault: string; agentCap: string; amount: bigint }, swap: Swap) {
  const typeArguments = pair(o.market);
  const [coin, receipt] = tx.moveCall({
    target: `${LEASH}::leash::begin_trade`, typeArguments,
    arguments: [tx.object(o.vault), tx.object(o.agentCap), tx.pure.u64(o.amount), tx.object.clock()],
  });
  const { bought, unused } = swap(tx, coin, o.amount);
  tx.moveCall({
    target: `${LEASH}::leash::finish_trade`, typeArguments,
    arguments: [tx.object(o.vault), receipt, bought, unused ?? zero(tx, o.market.in.type)],
  });
}
export const zero = (tx: Transaction, type: string) => tx.moveCall({ target: "0x2::coin::zero", typeArguments: [type] });

// === Reading ===

const VaultBytes = bcs.struct("Vault", {
  id: bcs.Address, input: bcs.u64(), output: bcs.u64(),
  maxPerTrade: bcs.u64(), dailyCap: bcs.u64(), minRate: bcs.u64(), expiresAt: bcs.u64(), version: bcs.u64(),
  activeAgent: bcs.option(bcs.Address), day: bcs.u64(), spentToday: bcs.u64(),
});
const CapBytes = bcs.struct("Cap", { id: bcs.Address, vault: bcs.Address });

export type Vault = { id: string; types: { in: string; out: string }; in: bigint; out: bigint; limits: Limits; spentToday: bigint; agentCap: string | null };

export async function readVault(client: ClientWithCoreApi, vault: string): Promise<Vault> {
  const { object } = await client.core.getObject({ objectId: vault, include: { content: true } });
  const tag = parseStructTag(object.type);
  if (tag.address !== LEASH || tag.module !== "leash" || tag.name !== "Vault") throw new Error("That object is not a Yeti Leash vault");
  const v = VaultBytes.parse(object.content);
  return {
    id: vault,
    types: { in: normalizeStructTag(tag.typeParams[0]), out: normalizeStructTag(tag.typeParams[1]) },
    in: BigInt(v.input), out: BigInt(v.output),
    limits: { maxPerTrade: BigInt(v.maxPerTrade), dailyCap: BigInt(v.dailyCap), minRate: BigInt(v.minRate), expiresAt: Number(v.expiresAt) },
    spentToday: Number(v.day) === Math.floor(Date.now() / 86_400_000) ? BigInt(v.spentToday) : 0n,
    agentCap: v.activeAgent,
  };
}

async function passes(client: ClientWithCoreApi, owner: string, kind: "OwnerCap" | "AgentCap") {
  const found: { cap: string; vault: string }[] = [];
  let cursor: string | null = null;
  do {
    const page: SuiClientTypes.ListOwnedObjectsResponse<{ content: true }> = await client.core.listOwnedObjects({ owner, type: `${LEASH}::leash::${kind}`, include: { content: true }, cursor });
    for (const o of page.objects) found.push({ cap: o.objectId, vault: CapBytes.parse(o.content).vault });
    cursor = page.hasNextPage ? page.cursor : null;
  } while (cursor);
  return found;
}
/** Every vault this wallet owns. */
export const ownedVaults = (client: ClientWithCoreApi, owner: string) => passes(client, owner, "OwnerCap");
/** Every vault this agent has been given a pass to, working or not. */
export const agentPasses = (client: ClientWithCoreApi, agent: string) => passes(client, agent, "AgentCap");

/** The least the vault takes back for `amount`. Rounds up, as the contract does. */
export const floorFor = (amount: bigint, minRate: bigint) => (amount * minRate + RATE - 1n) / RATE;
/** The rate for a trade that turns `amountIn` into `amountOut`, less `slack` percent. */
export const rateFor = (amountIn: bigint, amountOut: bigint, slack: number) => (amountOut * RATE * BigInt(Math.round((100 - slack) * 100))) / (amountIn * 10_000n);

export const show = (raw: bigint, coin: Coin) => {
  const n = Number(raw) / 10 ** coin.decimals;
  return coin.symbol === "$" ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `${n.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${coin.symbol}`;
};

const PLAIN: Record<string, string> = {
  ENotOwner: "Only the owner’s pass can do that",
  EAgentNotActive: "The owner has cut this agent off",
  EPolicyExpired: "The owner’s permission has run out",
  EOverTradeCap: "That’s more than the owner allows in one trade",
  EOverDailyCap: "That’s more than the owner allows in a day",
  EBelowFloor: "It gave back less than the owner asks for",
  EInsufficientFunds: "The vault doesn’t hold that much",
  EZeroAmount: "The amount has to be more than zero",
  UnusedValueWithoutDrop: "The money was never paid back",
};
export type Refusal = { name: string; why: string };
/** Why Sui cancelled a transaction, as the contract's own name for it and in plain words. */
export function refusal(error: SuiClientTypes.ExecutionError): Refusal {
  const name = error.$kind === "MoveAbort" ? error.MoveAbort.cleverError?.constantName ?? "MoveAbort"
    : /UnusedValueWithoutDrop|UNUSED_VALUE_WITHOUT_DROP/i.test(JSON.stringify(error)) ? "UnusedValueWithoutDrop" : error.$kind;
  return { name, why: explain(name, error.message) };
}
export const explain = (name: string, otherwise = "The vault refused") => PLAIN[name] ?? otherwise;

export * from "./markets";
export * from "./agent";
