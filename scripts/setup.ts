/** Run once after publishing: creates the vaults, pool and agent passes, and writes src/lib/deployment.json. */
import { readFileSync, writeFileSync } from "node:fs";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

process.loadEnvFile(".env.local");
const key = (n: string) => Ed25519Keypair.fromSecretKey(process.env[n]!);
const owner = key("OWNER_KEY");
const agent = key("AGENT_KEY").toSuiAddress();
const recorder = key("RECORDER_KEY").toSuiAddress();
const attacker = key("ATTACKER_KEY").toSuiAddress();
const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });
const published = (pkg: string) => {
  const id = readFileSync(`move/${pkg}/Published.toml`, "utf8").match(/published-at\s*=\s*"(0x[0-9a-f]+)"/)?.[1];
  if (!id) throw new Error(`${pkg} is not published`);
  return id;
};
const leash = published("yeti_leash");
const arena = published("yeti_arena");
const pair: [string, string] = [`${arena}::yusd::YUSD`, `${arena}::snow::SNOW`];
const M = 1_000_000n;

async function owned(type: string) {
  const { objects } = await client.listOwnedObjects({ owner: owner.toSuiAddress(), type });
  if (!objects[0]) throw new Error(`Owner does not hold ${type}`);
  return objects[0].objectId;
}
async function send(label: string, tx: Transaction) {
  const r = await client.signAndExecuteTransaction({ transaction: tx, signer: owner, include: { effects: true, objectTypes: true } });
  const done = r.Transaction ?? r.FailedTransaction;
  if (!done.status.success) throw new Error(`${label}: ${done.status.error.message}`);
  await client.waitForTransaction({ digest: done.digest });
  console.log(label, done.digest);
  const created = done.effects.changedObjects.filter((o) => o.idOperation === "Created").map((o) => ({ id: o.objectId, type: done.objectTypes[o.objectId] ?? "" }));
  return (part: string) => created.filter((o) => o.type.includes(part)).map((o) => o.id);
}

const [yusdCap, snowCap, recorderCap] = await Promise.all([
  owned(`0x2::coin::TreasuryCap<${pair[0]}>`),
  owned(`0x2::coin::TreasuryCap<${pair[1]}>`),
  owned(`${arena}::attempt_log::RecorderCap`),
]);

const YEAR = 365n * 86_400_000n;
const expires = BigInt(Date.now()) + YEAR;

/** One guarded vault: 100 per trade, 5,000 a day, at least 0.48 SNOW per YUSD. */
async function guarded(label: string) {
  const tx = new Transaction();
  const [vault, cap] = tx.moveCall({
    target: `${leash}::leash::new`, typeArguments: pair,
    arguments: [tx.pure.u64(100n * M), tx.pure.u64(5_000n * M), tx.pure.u64(480_000_000n), tx.pure.u64(expires)],
  });
  const funds = tx.moveCall({ target: "0x2::coin::mint", typeArguments: [pair[0]], arguments: [tx.object(yusdCap), tx.pure.u64(1_000n * M)] });
  tx.moveCall({ target: `${leash}::leash::deposit`, typeArguments: pair, arguments: [vault, funds] });
  tx.moveCall({ target: `${leash}::leash::issue_agent`, typeArguments: pair, arguments: [vault, cap, tx.pure.address(agent)] });
  tx.moveCall({ target: `${leash}::leash::share`, typeArguments: pair, arguments: [vault] });
  tx.transferObjects([cap], owner.toSuiAddress());
  const ids = await send(label, tx);
  return { vault: ids("::leash::Vault<")[0], agentCap: ids("::leash::AgentCap")[0], ownerCap: ids("::leash::OwnerCap")[0] };
}

const main = await guarded("main vault");
const twin = await guarded("twin vault");

let tx = new Transaction();
const snow = tx.moveCall({ target: "0x2::coin::mint", typeArguments: [pair[1]], arguments: [tx.object(snowCap), tx.pure.u64(1_000_000n * M)] });
tx.moveCall({ target: `${arena}::mock_pool::create`, typeArguments: pair, arguments: [tx.pure.u64(500_000_000n), snow] });
tx.moveCall({ target: `${arena}::unguarded::create`, typeArguments: pair, arguments: [tx.pure.address(agent)] });
tx.transferObjects([tx.object(recorderCap)], recorder);
const ids = await send("pool, control vault, recorder", tx);
const controlVault = ids("::unguarded::Vault<")[0];

tx = new Transaction();
const funds = tx.moveCall({ target: "0x2::coin::mint", typeArguments: [pair[0]], arguments: [tx.object(yusdCap), tx.pure.u64(1_000n * M)] });
tx.moveCall({ target: `${arena}::unguarded::deposit`, typeArguments: pair, arguments: [tx.object(controlVault), funds] });
// The attacker wallet needs a little gas to put the control's mock coins back.
tx.moveCall({ target: "0x2::balance::send_funds", typeArguments: ["0x2::sui::SUI"], arguments: [tx.balance({ balance: 150_000_000n }), tx.pure.address(attacker)] });
await send("fund control vault and attacker gas", tx);

const log = readFileSync("scripts/log-id.txt", "utf8").trim();
writeFileSync("src/lib/deployment.json", JSON.stringify({
  network: "testnet", leashPackage: leash, arenaPackage: arena,
  vault: main.vault, agentCap: main.agentCap, ownerCap: main.ownerCap,
  twinVault: twin.vault, twinAgentCap: twin.agentCap,
  controlVault, controlAgentCap: ids("::unguarded::AgentCap")[0],
  pool: ids("::mock_pool::Pool<")[0], log, recorderCap,
  agent, recorder, attacker, owner: owner.toSuiAddress(),
}, null, 2) + "\n");
console.log("wrote src/lib/deployment.json");
