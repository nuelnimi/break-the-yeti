/** Owner tool: tops the main vault up to a round number of mock YUSD. Usage: tsx scripts/fund.ts 100000 */
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { bcs } from "@mysten/sui/bcs";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import D from "../src/lib/deployment.json";

process.loadEnvFile(".env.local");
const owner = Ed25519Keypair.fromSecretKey(process.env.OWNER_KEY!);
const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });
const pair: [string, string] = [`${D.arenaPackage}::yusd::YUSD`, `${D.arenaPackage}::snow::SNOW`];
const target = BigInt(process.argv[2]) * 1_000_000n;
const { object } = await client.getObject({ objectId: D.vault, include: { content: true } });
const now = BigInt(bcs.u64().parse(object.content.slice(32, 40)));
if (now >= target) { console.log("already holds", now / 1_000_000n); process.exit(); }
const { objects } = await client.listOwnedObjects({ owner: owner.toSuiAddress(), type: `0x2::coin::TreasuryCap<${pair[0]}>` });
const tx = new Transaction();
const coin = tx.moveCall({ target: "0x2::coin::mint", typeArguments: [pair[0]], arguments: [tx.object(objects[0].objectId), tx.pure.u64(target - now)] });
tx.moveCall({ target: `${D.leashPackage}::leash::deposit`, typeArguments: pair, arguments: [tx.object(D.vault), coin] });
const r = await client.signAndExecuteTransaction({ transaction: tx, signer: owner });
console.log(r.$kind, (r.Transaction ?? r.FailedTransaction).digest);
