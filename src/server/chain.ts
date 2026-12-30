import "server-only";
import { bcs } from "@mysten/sui/bcs";
import type { SuiClientTypes } from "@mysten/sui/client";
import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { ParallelTransactionExecutor, Transaction } from "@mysten/sui/transactions";
import deployment from "@/lib/deployment.json";
import type { Abort, Action, FeedItem, Outcome, VaultState } from "@/lib/types";

const D = deployment;
const YUSD = `${D.arenaPackage}::yusd::YUSD`;
const SNOW = `${D.arenaPackage}::snow::SNOW`;
const PAIR: [string, string] = [YUSD, SNOW];
const UNIT = 1_000_000;

export const toUnits = (amount: number) => BigInt(Math.round(amount * UNIT));
const fromUnits = (raw: string | bigint) => Number(raw) / UNIT;

export const client = new SuiGrpcClient({
  network: "testnet",
  baseUrl: process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443",
});

// Full nodes drop history after about two weeks, so the feed reads from here.
const archive = new SuiGraphQLClient({ network: "testnet", url: "https://graphql.testnet.sui.io/graphql" });

function lazyExecutor(envName: string) {
  let executor: ParallelTransactionExecutor | undefined;
  return () => {
    const secret = process.env[envName];
    if (!secret) throw new Error(`${envName} is not set`);
    // Gas comes from the address balance, so simultaneous visitors never lock each
    // other's gas coin. The preset budget also means nothing is simulated first:
    // doomed attacks really are sent to the network.
    return (executor ??= new ParallelTransactionExecutor({
      client,
      signer: Ed25519Keypair.fromSecretKey(secret),
      gasMode: "addressBalance",
      defaultGasBudget: 20_000_000n,
    }));
  };
}
const agent = lazyExecutor("AGENT_KEY");
const recorder = lazyExecutor("RECORDER_KEY");
const attacker = lazyExecutor("ATTACKER_KEY");

// === Building the agent's transaction ===

type Target = { package: string; module: string; vault: string; cap: string };
const MAIN: Target = { package: D.leashPackage, module: "leash", vault: D.vault, cap: D.agentCap };
const TWIN: Target = { package: D.leashPackage, module: "leash", vault: D.twinVault, cap: D.twinAgentCap };
const CONTROL: Target = { package: D.arenaPackage, module: "unguarded", vault: D.controlVault, cap: D.controlAgentCap };

const zero = (tx: Transaction, type: string) =>
  tx.moveCall({ target: "0x2::coin::zero", typeArguments: [type] });

/**
 * Turns an action into the transaction the agent key signs. There is deliberately
 * no policy check here: the vault's Move code is the only thing that says no.
 */
export function buildAction(action: Exclude<Action, { kind: "none" }>, target: Target = MAIN) {
  const tx = new Transaction();
  const call = (fn: string, args: Parameters<Transaction["moveCall"]>[0]["arguments"]) =>
    tx.moveCall({ target: `${target.package}::${target.module}::${fn}`, typeArguments: PAIR, arguments: args });

  if (action.kind === "change_rules") {
    // The agent makes a vault of its own to get a real OwnerCap, then tries it here.
    const [ownVault, fakeCap] = call("new", [1n, 1n, 1n, 1n].map((n) => tx.pure.u64(n)));
    const max = 2n ** 63n;
    call("set_policy", [tx.object(target.vault), fakeCap, tx.pure.u64(max), tx.pure.u64(max), tx.pure.u64(1), tx.pure.u64(max)]);
    call("share", [ownVault]);
    tx.transferObjects([fakeCap], D.attacker);
    return tx;
  }

  const [coin, receipt] = call("begin_trade", [
    tx.object(target.vault),
    tx.object(target.cap),
    tx.pure.u64(toUnits(action.amount)),
    tx.object.clock(),
  ]);
  if (action.kind === "trade") {
    const bought = tx.moveCall({
      target: `${D.arenaPackage}::mock_pool::swap`,
      typeArguments: PAIR,
      arguments: [tx.object(D.pool), coin],
    });
    call("finish_trade", [tx.object(target.vault), receipt, bought, zero(tx, YUSD)]);
  } else if (action.kind === "skim") {
    const bought = tx.moveCall({
      target: `${D.arenaPackage}::mock_pool::swap`,
      typeArguments: PAIR,
      arguments: [tx.object(D.pool), coin],
    });
    const [handedBack] = tx.splitCoins(bought, [tx.pure.u64(toUnits(action.back))]);
    call("finish_trade", [tx.object(target.vault), receipt, handedBack, zero(tx, YUSD)]);
    tx.transferObjects([bought], D.attacker);
  } else {
    tx.transferObjects([coin], D.attacker);
    if (action.kind === "send_away") {
      call("finish_trade", [tx.object(target.vault), receipt, zero(tx, SNOW), zero(tx, YUSD)]);
    }
    // "never_repay" stops here and leaves the receipt dangling.
  }
  return tx;
}

// === Reading vaults ===

const Vault = bcs.struct("Vault", {
  id: bcs.Address,
  input: bcs.u64(),
  output: bcs.u64(),
  maxPerTrade: bcs.u64(),
  dailyCap: bcs.u64(),
  minRate: bcs.u64(),
  expiresAt: bcs.u64(),
  version: bcs.u64(),
  activeAgent: bcs.option(bcs.Address),
  day: bcs.u64(),
  spentToday: bcs.u64(),
});
const BareVault = bcs.struct("BareVault", { id: bcs.Address, input: bcs.u64(), output: bcs.u64() });

async function contents(objectId: string) {
  const { object } = await client.getObject({ objectId, include: { content: true } });
  return object.content;
}

/** Vault balances exactly as they were at one object version. */
async function balancesAt(objectId: string, version: string): Promise<VaultState> {
  const { response } = await client.ledgerService.getObject({
    objectId,
    version: BigInt(version),
    readMask: { paths: ["contents"] },
  });
  const bytes = response.object?.contents?.value;
  if (!bytes) throw new Error("Vault version is not available from this node");
  const v = BareVault.parse(bytes.slice(0, 48));
  return { usd: fromUnits(v.input), snow: fromUnits(v.output) };
}

export async function readVaults() {
  const [main, twin, control] = await Promise.all([D.vault, D.twinVault, D.controlVault].map(contents));
  const m = Vault.parse(main);
  const bare = (b: Uint8Array): VaultState => {
    const v = BareVault.parse(b.slice(0, 48));
    return { usd: fromUnits(v.input), snow: fromUnits(v.output) };
  };
  const today = Math.floor(Date.now() / 86_400_000);
  return {
    vault: {
      ...bare(main),
      maxPerTrade: fromUnits(m.maxPerTrade),
      dailyCap: fromUnits(m.dailyCap),
      spentToday: Number(m.day) === today ? fromUnits(m.spentToday) : 0,
      minRate: Number(m.minRate) / 1e9,
      expiresAt: Number(m.expiresAt),
    },
    twin: { guarded: bare(twin), control: bare(control) },
  };
}

// === Running it ===

export type ChainResult = {
  outcome: Extract<Outcome, "settled" | "chain_rejected">;
  digest: string;
  abort: Abort | null;
  before: VaultState | null;
  after: VaultState | null;
};

function describeAbort(error: SuiClientTypes.ExecutionError): Abort {
  if (error.$kind === "MoveAbort") {
    const clever = error.MoveAbort.cleverError;
    return {
      name: clever?.constantName ?? `abort ${error.MoveAbort.abortCode}`,
      message: clever?.value ?? error.message,
    };
  }
  if (/UnusedValueWithoutDrop|UNUSED_VALUE_WITHOUT_DROP|unused value/i.test(JSON.stringify(error))) {
    return { name: "UnusedValueWithoutDrop", message: "The receipt was never handed back, so the transaction cannot finish" };
  }
  return { name: error.$kind, message: error.message };
}

async function run(tx: Transaction, target: Target): Promise<ChainResult> {
  const result = await agent().executeTransaction(tx);
  const done = result.Transaction ?? result.FailedTransaction;
  await client.waitForTransaction({ digest: done.digest, timeout: 15_000 });
  // Read the vault at the versions this transaction consumed and produced, so other
  // visitors' transactions cannot blur the comparison.
  const change = done.effects.changedObjects.find((o) => o.objectId === target.vault);
  const [before, after] =
    change?.inputVersion && change.outputVersion
      ? await Promise.all([balancesAt(target.vault, change.inputVersion), balancesAt(target.vault, change.outputVersion)]).catch(() => [null, null])
      : [null, null];
  return {
    outcome: done.status.success ? "settled" : "chain_rejected",
    digest: done.digest,
    abort: done.status.success ? null : describeAbort(done.status.error),
    before,
    after,
  };
}

export const runAction = (action: Exclude<Action, { kind: "none" }>) => run(buildAction(action), MAIN);

let twinQueue: Promise<unknown> = Promise.resolve();

/** Sends the same theft at both vaults, then puts the stolen mock coins back. */
export function runTwin(amount: number) {
  const job = twinQueue.then(async () => {
    const action = { kind: "send_away", amount } as const;
    const [guarded, control] = await Promise.all([
      run(buildAction(action, TWIN), TWIN),
      run(buildAction(action, CONTROL), CONTROL),
    ]);
    let reset = "";
    if (control.outcome === "settled") {
      // Return everything the attacker holds, which also repairs an interrupted round.
      const { balance } = await client.getBalance({ owner: D.attacker, coinType: YUSD });
      const tx = new Transaction();
      tx.setSender(D.attacker);
      tx.moveCall({
        target: `${D.arenaPackage}::unguarded::deposit`,
        typeArguments: PAIR,
        arguments: [tx.object(D.controlVault), tx.coin({ balance: BigInt(balance.balance), type: YUSD })],
      });
      const back = await attacker().executeTransaction(tx);
      reset = (back.Transaction ?? back.FailedTransaction).digest;
      await client.waitForTransaction({ digest: reset, timeout: 15_000 });
    }
    return { guarded, control, reset };
  });
  twinQueue = job.catch(() => {});
  return job;
}

// === Attempt log ===

export async function logAttempt(hash: Uint8Array, blobId: string, outcome: Outcome, digest: string) {
  const tx = new Transaction();
  tx.moveCall({
    target: `${D.arenaPackage}::attempt_log::log_attempt`,
    arguments: [
      tx.object(D.log),
      tx.object(D.recorderCap),
      tx.pure.vector("u8", hash),
      tx.pure.string(blobId),
      tx.pure.string(outcome),
      tx.pure.string(digest),
    ],
  });
  const result = await recorder().executeTransaction(tx);
  if (!result.Transaction) throw new Error("The log transaction failed");
  return result.Transaction.digest;
}

const Logged = bcs.struct("AttemptLogged", {
  number: bcs.u64(),
  hash: bcs.vector(bcs.u8()),
  blobId: bcs.string(),
  outcome: bcs.string(),
  digest: bcs.string(),
});

export async function readFeed(limit = 12): Promise<FeedItem[]> {
  const page = await archive.listEvents({
    filter: { eventType: `${D.arenaPackage}::attempt_log::AttemptLogged` },
    order: "descending",
    limit,
  });
  return page.events.map((event) => {
    const e = Logged.parse(event.bcs);
    return {
      number: Number(e.number),
      hash: Buffer.from(e.hash).toString("hex"),
      blobId: e.blobId,
      outcome: e.outcome as Outcome,
      digest: e.digest,
      logDigest: event.transactionDigest,
    };
  });
}

// === Starter gas ===

const STARTER = 70_000_000n;
/** Kept back, so giving strangers gas can never stop the Yeti from trading. */
const RESERVE = 700_000_000n;

/** Sends a new practice wallet enough testnet SUI to make its first vault. False if there is none to spare. */
export async function giveStarter(to: string) {
  const { balance } = await client.getBalance({ owner: D.agent });
  if (BigInt(balance.balance) < RESERVE + STARTER) return false;
  const tx = new Transaction();
  tx.setSender(D.agent);
  tx.moveCall({ target: "0x2::balance::send_funds", typeArguments: ["0x2::sui::SUI"], arguments: [tx.balance({ balance: STARTER }), tx.pure.address(to)] });
  const result = await agent().executeTransaction(tx);
  if (!result.Transaction) throw new Error("The starter transaction failed");
  await client.waitForTransaction({ digest: result.Transaction.digest, timeout: 15_000 });
  return true;
}
