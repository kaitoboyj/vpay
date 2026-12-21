/**
 * Jupiter swap execution: fetch quote, build transaction, sign, and broadcast.
 * Uses the wallet's Solana secret key for signing.
 */

import { Connection, Keypair, VersionedTransaction, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { getSwapQuote, getSwapTransaction, TOKEN_MINTS, type SwapQuote, type TokenSymbol } from "./jupiter";

const SOL_RPC = import.meta.env["VITE_SOLANA_RPC"] ?? "https://api.mainnet-beta.solana.com";

export interface SwapResult {
  signature: string;
  inputSymbol: TokenSymbol;
  outputSymbol: TokenSymbol;
  inputAmount: string;
  outputAmount: string;
}

/** Execute a full swap: quote → build tx → sign → broadcast → confirm. */
export async function executeSwap(
  fromSymbol: TokenSymbol,
  toSymbol: TokenSymbol,
  amount: string,
  solanaSecretKey: Uint8Array,
  solanaPublicKey: string,
): Promise<SwapResult> {
  // 1. Get quote
  const quote = await getSwapQuote(TOKEN_MINTS[fromSymbol], TOKEN_MINTS[toSymbol], amount);

  // 2. Get serialized swap transaction from Jupiter
  const swapTxBase64 = await getSwapTransaction(quote, solanaPublicKey);

  // 3. Decode base64 → bytes
  const swapTxBuffer = Uint8Array.from(atob(swapTxBase64), (c) => c.charCodeAt(0));

  // 4. Deserialize into VersionedTransaction
  const transaction = VersionedTransaction.deserialize(swapTxBuffer);

  // 5. Create keypair from secret key and sign
  const payer = await Keypair.fromSecretKey(solanaSecretKey);
  await transaction.sign([payer]);

  // 6. Broadcast and confirm
  const conn = new Connection(SOL_RPC, "confirmed");
  const rawTx = transaction.serialize();
  const signature = await conn.sendRawTransaction(rawTx, {
    maxRetries: 3n,
    skipPreflight: false,
  });

  // 7. Wait for confirmation
  await conn.confirmTransaction(signature, "confirmed");

  return {
    signature,
    inputSymbol: fromSymbol,
    outputSymbol: toSymbol,
    inputAmount: amount,
    outputAmount: quote.outAmount,
  };
}

/** Get the Solana explorer URL for a transaction signature. */
export function getExplorerUrl(signature: string): string {
  return `https://solscan.io/tx/${signature}`;
}

/** Verify a Solana transaction signature on-chain. */
export async function verifyTransaction(signature: string): Promise<boolean> {
  try {
    const conn = new Connection(SOL_RPC, "confirmed");
    const status = await conn.getSignatureStatuses([signature]);
    return status.value[0]?.confirmationStatus === "confirmed" || status.value[0]?.confirmationStatus === "finalized";
  } catch {
    return false;
  }
}

export { type SwapQuote };
