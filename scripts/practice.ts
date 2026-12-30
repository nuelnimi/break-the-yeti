/**
 * Owner tool, run once: lets anyone get practice money for their own vault. Opens a mock
 * pool that sells $1,000 of YUSD for 0.001 testnet SUI, and fills the SNOW pool so deep
 * that visitors can't empty it. Adds the new pool to src/lib/deployment.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

process.loadEnvFile(".env.local");
const file = "src/lib/deployment.json";
const D = JSON.parse(readFileSync(file, "utf8"));
if (D.faucet) throw new Error("There is already a practice money pool");
const owner = Ed25519Keypair.fromSecretKey(process.env.OWNER_KEY!);
const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });
const YUSD = `${D.arenaPackage}::yusd::YUSD`, SNOW = `${D.arenaPackage}::snow::SNOW`;
const PLENTY = 10n ** 18n;
const cap = async (coin: string) => (await client.listOwnedObjects({ owner: owner.toSuiAddress(), type: `0x2::coin::TreasuryCap<${coin}>` })).objects[0].objectId;
const [yusd, snow] = await Promise.all([cap(YUSD), cap(SNOW)]);

const tx = new Transaction();
const mint = (coin: string, treasury: string) => tx.moveCall({ target: "0x2::coin::mint", typeArguments: [coin], arguments: [tx.object(treasury), tx.pure.u64(PLENTY)] });
tx.moveCall({ target: `${D.arenaPackage}::mock_pool::create`, typeArguments: ["0x2::sui::SUI", YUSD], arguments: [tx.pure.u64(10n ** 12n), mint(YUSD, yusd)] });
tx.moveCall({ target: `${D.arenaPackage}::mock_pool::add_liquidity`, typeArguments: [YUSD, SNOW], arguments: [tx.object(D.pool), mint(SNOW, snow)] });
const r = await client.signAndExecuteTransaction({ transaction: tx, signer: owner, include: { effects: true, objectTypes: true } });
const done = r.Transaction ?? r.FailedTransaction;
if (!done.status.success) throw new Error(done.status.error.message);
D.faucet = done.effects.changedObjects.find((o) => o.idOperation === "Created" && done.objectTypes[o.objectId]?.includes("::mock_pool::Pool<"))!.objectId;
writeFileSync(file, JSON.stringify(D, null, 2) + "\n");
console.log("practice money pool", D.faucet, done.digest, done.effects.gasUsed);
