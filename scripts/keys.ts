/** Creates the testnet keys once, in .env.local. Prints addresses, never secrets. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";

const FILE = ".env.local";
const NAMES = ["OWNER_KEY", "AGENT_KEY", "RECORDER_KEY", "ATTACKER_KEY"] as const;

let env = existsSync(FILE) ? readFileSync(FILE, "utf8") : readFileSync(".env.example", "utf8");
for (const name of NAMES) {
  const line = new RegExp(`^${name}=(.*)$`, "m");
  let secret = env.match(line)?.[1]?.trim();
  if (!secret) {
    secret = new Ed25519Keypair().getSecretKey();
    env = line.test(env) ? env.replace(line, `${name}=${secret}`) : `${env}\n${name}=${secret}\n`;
  }
  console.log(name.replace("_KEY", "").toLowerCase().padEnd(9), Ed25519Keypair.fromSecretKey(secret).toSuiAddress());
  if (name === "OWNER_KEY") {
    // The Sui CLI publishes with the owner key, from a keystore inside this (ignored) folder.
    const bytes = decodeSuiPrivateKey(secret).secretKey;
    mkdirSync(".keys/sui", { recursive: true });
    writeFileSync(".keys/sui/sui.keystore", JSON.stringify([Buffer.from([0, ...bytes]).toString("base64")]), { mode: 0o600 });
  }
}
writeFileSync(FILE, env, { mode: 0o600 });
