/** Asks the public testnet faucet for SUI for one address. */
import { getFaucetHost, requestSuiFromFaucetV2 } from "@mysten/sui/faucet";
const recipient = process.argv[2];
requestSuiFromFaucetV2({ host: getFaucetHost("testnet"), recipient })
  .then((r) => console.log("ok", recipient.slice(0, 10), r.coins_sent?.map((c) => c.amount)))
  .catch((e) => { console.log("failed", recipient.slice(0, 10), e.message); process.exitCode = 1; });
