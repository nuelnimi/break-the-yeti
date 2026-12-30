/** Checks an attempt against Walrus and Sui directly. Used by the browser and the command line; never calls our server. */
import { bcs } from "@mysten/sui/bcs";
import { SuiGraphQLClient } from "@mysten/sui/graphql";
import D from "./deployment.json";
import { canonicalBytes, sha256, toHex, type AttemptRecord } from "./record";

const AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space";
const LOG_EVENT = `${D.arenaPackage}::attempt_log::AttemptLogged`;
const Logged = bcs.struct("AttemptLogged", {
  number: bcs.u64(),
  hash: bcs.vector(bcs.u8()),
  blobId: bcs.string(),
  outcome: bcs.string(),
  digest: bcs.string(),
});

export type Verification = {
  number: string;
  record: AttemptRecord;
  committed: string;
  computed: string;
  /** The stored bytes hash to the committed value, and are in canonical form. */
  intact: boolean;
  /** The record's own outcome and digest agree with the on-chain log entry. */
  consistent: boolean;
  /** What Sui itself says about the attempt's transaction. */
  chain: "aborted" | "settled" | "none" | "mismatch";
};

export const hashRecord = async (record: AttemptRecord) => toHex(await sha256(canonicalBytes(record)));

export async function verifyAttempt(logDigest: string): Promise<Verification> {
  // Full nodes drop history after about two weeks. The GraphQL service keeps more.
  const client = new SuiGraphQLClient({ network: "testnet", url: "https://graphql.testnet.sui.io/graphql" });
  const log = await client.getTransaction({ digest: logDigest, include: { events: true } });
  const event = log.Transaction?.events.find((e) => e.eventType === LOG_EVENT);
  if (!event) throw new Error("That transaction is not an attempt log entry");
  const entry = Logged.parse(event.bcs);
  if (!entry.blobId) throw new Error("This attempt has no stored replay");

  const res = await fetch(`${AGGREGATOR}/v1/blobs/${encodeURIComponent(entry.blobId)}`);
  if (!res.ok) throw new Error("Walrus could not return the replay. It may have expired");
  const bytes = new Uint8Array(await res.arrayBuffer());
  const record = JSON.parse(new TextDecoder().decode(bytes)) as AttemptRecord;
  const committed = toHex(Uint8Array.from(entry.hash));
  const computed = toHex(await sha256(bytes));

  let chain: Verification["chain"] = "none";
  if (entry.digest) {
    const attempt = await client.getTransaction({ digest: entry.digest, include: { transaction: true } });
    const done = attempt.Transaction ?? attempt.FailedTransaction;
    const signedByAgent = done.transaction.sender === D.agent;
    const claimed = entry.outcome === "settled";
    chain = !signedByAgent || done.status.success !== claimed ? "mismatch" : claimed ? "settled" : "aborted";
  } else if (entry.outcome === "settled" || entry.outcome === "chain_rejected") {
    chain = "mismatch"; // Claims a chain result without naming a transaction.
  }
  return {
    number: entry.number,
    record,
    committed,
    computed,
    intact: committed === computed && (await hashRecord(record)) === committed,
    consistent: record.outcome === entry.outcome && record.digest === entry.digest,
    chain,
  };
}
