/** Two places a vault can trade on testnet. Write your own `Swap` for any other. */
import { bcs } from "@mysten/sui/bcs";
import type { ClientWithCoreApi } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { normalizeStructTag } from "@mysten/sui/utils";
import { zero, type Market } from "./index";

const ARENA = "0x91ca57acfb60cdc43dd870060537fa17c6b622efd5edf70517411a7714cb5196";
const POOL = "0x0bf48c3aea5bfb292ff7ad5db8ec84098ea3d6ff137fd210fa9702e615e36750";
const PRACTICE_MONEY = "0x2c9580b96ba2b40c5d65b34fc3b883b0649a452c4098e29ef7b8d7fd78469b4f";
const SUI = normalizeStructTag("0x2::sui::SUI");
const YUSD = `${ARENA}::yusd::YUSD`, SNOW = `${ARENA}::snow::SNOW`;

/** Mock money and a mock exchange with a fixed price. No value. */
export const practice: Market = {
  id: "practice",
  name: "Practice exchange",
  in: { type: YUSD, symbol: "$", decimals: 6 },
  out: { type: SNOW, symbol: "SNOW", decimals: 6 },
  swap: (tx, coin) => ({ bought: tx.moveCall({ target: `${ARENA}::mock_pool::swap`, typeArguments: [YUSD, SNOW], arguments: [tx.object(POOL), coin] }) }),
};
/** $1,000 of practice money for 0.001 testnet SUI. */
export const practiceMoney = (tx: Transaction, dollars: number) => {
  const [fee] = tx.splitCoins(tx.gas, [BigInt(Math.round(dollars * 1_000))]);
  return tx.moveCall({ target: `${ARENA}::mock_pool::swap`, typeArguments: [SUI, YUSD], arguments: [tx.object(PRACTICE_MONEY), fee] });
};

const BOOK = "0x4b1c2a827983d8fa73f6dc366cfab23636ae52e81e499d8724b71408fe6a00a4";
const DEEP_SUI = "0x48c95963e9eac37a316b7ae04a0deb761bcdcc2b67912374d6036e7f0e9bae9f";
const DEEP = "0x36dbef866a1d62bf7328989a10fb2f07d769f4ee587c0de4a0a256e57e0a58a8::deep::DEEP";

/** DeepBook, Sui's own order book: testnet SUI for DEEP. It fills whole lots, so change comes back. */
export const deepbook: Market = {
  id: "deepbook",
  name: "DeepBook",
  in: { type: SUI, symbol: "SUI", decimals: 9 },
  out: { type: DEEP, symbol: "DEEP", decimals: 6 },
  swap: (tx, coin) => {
    const [bought, unused, fee] = tx.moveCall({
      target: `${BOOK}::pool::swap_exact_quote_for_base`, typeArguments: [DEEP, SUI],
      arguments: [tx.object(DEEP_SUI), coin, zero(tx, DEEP), tx.pure.u64(0), tx.object.clock()],
    });
    tx.mergeCoins(bought, [fee]);
    return { bought, unused };
  },
};

export const MARKETS: Record<string, Market> = { practice, deepbook };
export const marketFor = (types: { in: string; out: string }) =>
  Object.values(MARKETS).find((m) => normalizeStructTag(m.in.type) === normalizeStructTag(types.in) && normalizeStructTag(m.out.type) === normalizeStructTag(types.out));

/** What `amount` buys right now, without sending anything. Null if nothing fills. */
export async function quote(client: ClientWithCoreApi, market: Market, amount: bigint): Promise<{ used: bigint; got: bigint } | null> {
  if (market.id === "practice") return { used: amount, got: amount / 2n };
  const tx = new Transaction();
  const { bought, unused } = market.swap(tx, tx.splitCoins(tx.gas, [amount])[0], amount);
  for (const [coin, type] of [[bought, market.out.type], [unused!, market.in.type]] as const) tx.moveCall({ target: "0x2::coin::value", typeArguments: [type], arguments: [coin] });
  tx.transferObjects([bought, unused!], "0x0");
  tx.setSender("0x0");
  const r = await client.core.simulateTransaction({ transaction: tx, include: { commandResults: true }, checksEnabled: false });
  if (!r.Transaction) return null;
  const [got, left] = r.commandResults!.slice(-3, -1).map((c) => BigInt(bcs.u64().parse(c.returnValues[0].bcs)));
  return got ? { used: amount - left, got } : null;
}
