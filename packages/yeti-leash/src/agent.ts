import type { ClientWithCoreApi } from "@mysten/sui/client";
import type { Signer } from "@mysten/sui/cryptography";
import { ParallelTransactionExecutor, Transaction, type TransactionArgument } from "@mysten/sui/transactions";
import { refusal, trade, type Market, type Refusal, type Swap } from "./index";

/** Gas set aside per transaction. What isn't used comes back. */
export const AGENT_GAS = 8_000_000n;
/** Gas money an agent starts with: enough for a couple of dozen trades. */
export const AGENT_START = 24_000_000n;

/** Sends SUI for gas to an agent's address balance, where this runner spends it from. */
export function fuel(tx: Transaction, coin: TransactionArgument, agent: string) {
  const balance = tx.moveCall({ target: "0x2::coin::into_balance", typeArguments: ["0x2::sui::SUI"], arguments: [coin] });
  tx.moveCall({ target: "0x2::balance::send_funds", typeArguments: ["0x2::sui::SUI"], arguments: [balance, tx.pure.address(agent)] });
}

export type Sent = { digest: string; refused: Refusal | null };

/**
 * Sends an agent's transactions. Nothing is tried out first, so a trade the vault
 * refuses still reaches Sui and leaves a transaction anyone can look up.
 */
export function agentRunner(client: ClientWithCoreApi, signer: Signer) {
  const executor = new ParallelTransactionExecutor({ client, signer, gasMode: "addressBalance", defaultGasBudget: AGENT_GAS });
  const submit = (build: (tx: Transaction) => void) => {
    const tx = new Transaction();
    tx.setSender(signer.toSuiAddress());
    build(tx);
    return executor.executeTransaction(tx);
  };
  const send = async (build: (tx: Transaction) => void): Promise<Sent> => {
    const r = await submit(build).catch(async (error) => {
      // Another program is using this agent too, so our copy of its pass is out of date.
      // Sui turned the transaction away before running it, so sending it again is safe.
      if (!/needs to be rebuilt|not available for consumption/i.test(String(error?.message))) throw error;
      await executor.resetCache();
      return submit(build);
    });
    const done = r.Transaction ?? r.FailedTransaction;
    await client.core.waitForTransaction({ digest: done.digest, timeout: 20_000 });
    return { digest: done.digest, refused: done.status.success ? null : refusal(done.status.error) };
  };
  return {
    address: signer.toSuiAddress(),
    send,
    trade(o: { market: Market; vault: string; agentCap: string; amount: bigint }, swap: Swap = o.market.swap) {
      return send((tx) => trade(tx, o, swap));
    },
  };
}
