/**
 * On-chain balance fetching for Solana and EVM chains.
 * Uses @solana/web3.js for Solana balances (SOL + SPL tokens)
 * and ethers for EVM native balances.
 */

import { Connection, PublicKey } from "@solana/web3.js";
import { ethers } from "ethers";
import { TOKEN_MINTS, type TokenSymbol } from "./jupiter";
import type { WalletAddressSummary } from "./wallet";

const SOL_RPC = import.meta.env.VITE_SOLANA_RPC ?? "https://api.mainnet-beta.solana.com";

export interface TokenBalance {
  symbol: string;
  mint: string;
  amount: number;
  decimals: number;
  uiAmount: number;
}

export interface SolanaBalances {
  sol: number;
  tokens: TokenBalance[];
}

export interface EvmBalance {
  chainId: number;
  chainName: string;
  symbol: string;
  amount: number;
}

export interface AllBalances {
  solana: SolanaBalances | null;
  evm: EvmBalance[];
  totalUsd: number;
}

const DECIMALS: Record<string, number> = {
  [TOKEN_MINTS.SOL]: 9,
  [TOKEN_MINTS.USDC]: 6,
  [TOKEN_MINTS.USDT]: 6,
  [TOKEN_MINTS.JUP]: 6,
  [TOKEN_MINTS.BONK]: 5,
};

const EVM_RPCS: Record<number, { name: string; symbol: string; url: string }> = {
  1: { name: "Ethereum", symbol: "ETH", url: "https://eth.llamarpc.com" },
  56: { name: "BNB Smart Chain", symbol: "BNB", url: "https://bsc-dataseed.binance.org" },
  137: { name: "Polygon", symbol: "MATIC", url: "https://polygon-rpc.com" },
  8453: { name: "Base", symbol: "ETH", url: "https://mainnet.base.org" },
};

/** Fetch SOL balance and all SPL token balances for a wallet. */
export async function fetchSolanaBalances(address: string): Promise<SolanaBalances> {
  const conn = new Connection(SOL_RPC, "confirmed");
  const pubkey = new PublicKey(address);

  const [lamportsStr, tokenAccountsResp] = await Promise.all([
    conn.getBalance(pubkey).then((v) => Number(v)),
    conn.getTokenAccountsByOwner(
      pubkey,
      { programId: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA") },
      { encoding: "jsonParsed" },
    ),
  ]);

  const sol = lamportsStr / 1e9;
  const knownMints = Object.entries(TOKEN_MINTS) as [TokenSymbol, string][];

  const tokens: TokenBalance[] = [];
  for (const account of tokenAccountsResp.value) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = account.account.data as any;
    const parsed = data?.parsed;
    if (!parsed || parsed.type !== "account") continue;

    const mint = parsed.info?.mint as string;
    const decimals = parsed.info?.tokenAmount?.decimals as number;
    const amount = Number(parsed.info?.tokenAmount?.amount ?? 0);
    const uiAmount = parsed.info?.tokenAmount?.uiAmount ?? amount / Math.pow(10, decimals);

    const known = knownMints.find(([, m]) => m === mint);
    if (uiAmount > 0) {
      tokens.push({
        symbol: known ? known[0] : "UNKNOWN",
        mint,
        amount,
        decimals,
        uiAmount,
      });
    }
  }

  // Always include SOL as a token entry for display
  tokens.unshift({
    symbol: "SOL",
    mint: TOKEN_MINTS.SOL,
    amount: lamportsStr,
    decimals: 9,
    uiAmount: sol,
  });

  return { sol, tokens };
}

/** Fetch native balance for a single EVM chain. */
export async function fetchEvmBalance(address: string, chainId: number): Promise<EvmBalance> {
  const config = EVM_RPCS[chainId];
  if (!config) return { chainId, chainName: "Unknown", symbol: "?", amount: 0 };
  const provider = new ethers.JsonRpcProvider(config.url);
  const balance = await provider.getBalance(address);
  const amount = Number(ethers.formatEther(balance));
  return { chainId, chainName: config.name, symbol: config.symbol, amount };
}

/** Fetch balances for all chains from a wallet address summary. */
export async function fetchAllBalances(addresses: WalletAddressSummary): Promise<AllBalances> {
  const evmChainIds = [1, 56, 137, 8453];
  const evmAddresses = [
    { chainId: 1, address: addresses.ethereum },
    { chainId: 56, address: addresses.bsc },
    { chainId: 137, address: addresses.polygon },
    { chainId: 8453, address: addresses.base },
  ].filter((e) => e.address);

  const solanaPromise = addresses.solana ? fetchSolanaBalances(addresses.solana) : Promise.resolve(null);
  const evmPromises = evmAddresses.map((e) => fetchEvmBalance(e.address, e.chainId).catch(() => ({ chainId: e.chainId, chainName: EVM_RPCS[e.chainId]?.name ?? "Unknown", symbol: EVM_RPCS[e.chainId]?.symbol ?? "?", amount: 0 })));

  const [solana, evmResults] = await Promise.all([solanaPromise, Promise.all(evmPromises)]);

  return {
    solana,
    evm: evmResults.filter((e) => e.amount > 0 || evmChainIds.includes(e.chainId)),
    totalUsd: 0,
  };
}

/** Get the SOL price in USD from Jupiter quote API (SOL → USDC). */
export async function getSolPriceUsd(): Promise<number> {
  try {
    const params = new URLSearchParams({
      inputMint: TOKEN_MINTS.SOL,
      outputMint: TOKEN_MINTS.USDC,
      amount: "1000000000",
      slippageBps: "300",
      swapMode: "ExactIn",
    });
    const res = await fetch(`https://quote-api.jup.ag/v6/quote?${params}`);
    if (!res.ok) return 0;
    const data = await res.json();
    return Number(data.outAmount) / 1e6;
  } catch {
    return 0;
  }
}

export { EVM_RPCS, DECIMALS };
