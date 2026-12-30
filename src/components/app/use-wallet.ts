"use client";
import type { SuiClientTypes } from "@mysten/sui/client";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import { fromBase64 } from "@mysten/sui/utils";
import { getWallets, signTransaction, type Wallet, type WalletAccount, type WalletWithFeatures, type StandardConnectFeature, type SuiWalletFeatures } from "@mysten/wallet-standard";
import { useCallback, useEffect, useState } from "react";
import { refusal } from "yeti-leash";

export const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });
export const FAUCET = (address: string) => `https://faucet.sui.io/?address=${address}`;
const TESTNET = "sui:testnet", LAST = "yeti:wallet", PRACTICE = "yeti:practice-wallet";

type Done = SuiClientTypes.Transaction<{ effects: true; objectTypes: true }>;
export type Session = { name: string; practice: boolean; address: string; send: (build: (tx: Transaction) => void) => Promise<Done> };
type SuiWallet = WalletWithFeatures<StandardConnectFeature & Partial<SuiWalletFeatures>>;

const usable = (w: Wallet): w is SuiWallet => "standard:connect" in w.features && ("sui:signTransaction" in w.features || "sui:signTransactionBlock" in w.features) && w.chains.some((c) => c === TESTNET);
export const label = (w: Wallet) => (/metamask/i.test(w.name) ? "MetaMask" : w.name);

function finish(result: SuiClientTypes.TransactionResult<{ effects: true; objectTypes: true }>): Done {
  if (result.$kind === "FailedTransaction") {
    const { status } = result.FailedTransaction;
    throw new Error(status.success ? "Sui did not accept it" : refusal(status.error).why);
  }
  return result.Transaction;
}
const include = { effects: true, objectTypes: true } as const;

function fromWallet(wallet: SuiWallet, account: WalletAccount): Session {
  return {
    name: label(wallet), practice: false, address: account.address,
    async send(build) {
      const tx = new Transaction();
      tx.setSender(account.address);
      build(tx);
      // Built here, so the wallet shows and signs exactly what this page made.
      await tx.build({ client });
      const signed = await signTransaction(wallet, { transaction: tx, account, chain: TESTNET });
      const done = finish(await client.executeTransaction({ transaction: fromBase64(signed.bytes), signatures: [signed.signature], include }));
      await client.waitForTransaction({ digest: done.digest });
      return done;
    },
  };
}

/** A throwaway testnet wallet that lives in this browser, for people without one. */
function practiceWallet(): Session {
  let secret = localStorage.getItem(PRACTICE);
  if (!secret) localStorage.setItem(PRACTICE, (secret = new Ed25519Keypair().getSecretKey()));
  const signer = Ed25519Keypair.fromSecretKey(secret), address = signer.toSuiAddress();
  return {
    name: "Practice wallet", practice: true, address,
    async send(build) {
      const { balance } = await client.getBalance({ owner: address });
      if (BigInt(balance.balance) === 0n) {
        const r = await fetch("/api/starter", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address }) });
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "The free test SUI didn’t arrive. Try again.");
      }
      const tx = new Transaction();
      tx.setSender(address);
      build(tx);
      const done = finish(await client.signAndExecuteTransaction({ transaction: tx, signer, include }));
      await client.waitForTransaction({ digest: done.digest });
      return done;
    },
  };
}

const BLOCKED = /failed to open new window|popup.*block/i, SHUT = /closed the wallet window|window.*closed/i, NO = /reject|denied|declin|cancel/i;
/** Why a wallet didn't connect. Closing it, saying no and a blocked window are three different things. */
export function connectTrouble(error: unknown, name: string): string {
  const m = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  if (BLOCKED.test(m)) return `Your browser blocked the ${name} window. Allow pop-ups for this site, then try again.`;
  if (SHUT.test(m)) return `The ${name} window closed before it finished. Nothing changed.`;
  if (NO.test(m)) return `${name} wasn’t given permission. Nothing changed.`;
  return trouble(error);
}

/** What went wrong, for someone who doesn't know what gas is. */
export function trouble(error: unknown): string {
  const m = error instanceof Error ? error.message : String(error);
  if (BLOCKED.test(m)) return "Your browser blocked the wallet window. Allow pop-ups for this site, then try again.";
  if (SHUT.test(m)) return "The wallet window closed before you approved. Nothing changed.";
  if (NO.test(m) && !/Sui cancel/i.test(m)) return "You said no in your wallet. Nothing changed.";
  if (/insufficient|no valid gas|not enough|unable to perform gas|gas selection/i.test(m)) return "This wallet needs a little more testnet SUI.";
  if (/fetch|network|timeout|unavailable/i.test(m)) return "Sui testnet didn’t answer. Try again.";
  return m.length > 160 ? `${m.slice(0, 160)}…` : m;
}

let offered = false;
/** Adds the two wallets that don't announce themselves. */
function offerMore() {
  if (offered) return;
  offered = true;
  // Slush runs in a tab when it isn't installed, so nobody needs an extension.
  void import("@mysten/slush-wallet").then((m) => m.registerSlushWallet("Yeti Leash")).catch(() => {});
  // MetaMask doesn't speak Sui by itself. Its Sui add-on does.
  if ("ethereum" in window) void import("@kunalabs-io/sui-snap-wallet").then((m) => m.registerSuiSnapWallet()).catch(() => {});
}

export function useWallet() {
  const [wallets, setWallets] = useState<SuiWallet[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const registry = getWallets();
    const list = () => setWallets(registry.get().filter(usable));
    const off = [registry.on("register", list), registry.on("unregister", list)];
    list();
    offerMore();
    if (localStorage.getItem(LAST) === "practice") setSession(practiceWallet());
    setReady(true);
    return () => off.forEach((f) => f());
  }, []);

  // Comes back quietly next time, if the wallet still allows this site.
  useEffect(() => {
    const last = localStorage.getItem(LAST), wallet = wallets.find((w) => w.name === last);
    if (session || !wallet) return;
    let live = true;
    void wallet.features["standard:connect"].connect({ silent: true }).then(({ accounts }) => { if (live && accounts[0]) setSession(fromWallet(wallet, accounts[0])); }).catch(() => {});
    return () => { live = false; };
  }, [wallets, session]);

  const connect = useCallback(async (wallet: SuiWallet) => {
    const { accounts } = await wallet.features["standard:connect"].connect();
    const account = accounts.find((a) => a.chains.some((c) => c === TESTNET)) ?? accounts[0];
    if (!account) throw new Error("That wallet didn’t share an account.");
    localStorage.setItem(LAST, wallet.name);
    setSession(fromWallet(wallet, account));
  }, []);
  const practice = useCallback(() => { localStorage.setItem(LAST, "practice"); setSession(practiceWallet()); }, []);
  const leave = useCallback(() => { localStorage.removeItem(LAST); setSession(null); }, []);
  return { wallets, session, ready, connect, practice, leave };
}
