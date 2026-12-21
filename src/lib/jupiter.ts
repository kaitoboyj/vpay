/**
 * Jupiter Swap service for Solana token swaps.
 * Uses Jupiter Quote API v6 + Swap API for browser-side swap quote fetching.
 * Transaction signing happens client-side with the wallet's secret key.
 */

const JUP_QUOTE = "https://quote-api.jup.ag/v6/quote";
const JUP_SWAP = "https://quote-api.jup.ag/v6/swap";

export interface SwapQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  slippageBps: number;
  otherAmountThreshold: string;
  swapTransaction?: string;
}

/** Well-known Solana token mints */
export const TOKEN_MINTS = {
  SOL: "So11111111111111111111111111111111111111112",
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  JUP: "JUPyiwrYJFskUPiWa7RjeN3CDfMw2fVPN1s5238bCcy",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pgPNw",
} as const;

export type TokenSymbol = keyof typeof TOKEN_MINTS;

export const TOKEN_LIST: { symbol: TokenSymbol; name: string; mint: string; icon: string }[] = [
  { symbol: "SOL", name: "Solana", mint: TOKEN_MINTS.SOL, icon: "◎" },
  { symbol: "USDC", name: "USD Coin", mint: TOKEN_MINTS.USDC, icon: "$" },
  { symbol: "USDT", name: "Tether", mint: TOKEN_MINTS.USDT, icon: "₮" },
  { symbol: "JUP", name: "Jupiter", mint: TOKEN_MINTS.JUP, icon: "🪐" },
  { symbol: "BONK", name: "Bonk", mint: TOKEN_MINTS.BONK, icon: "🐕" },
];

export async function getSwapQuote(
  inputMint: string,
  outputMint: string,
  amount: string,
  slippageBps: number = 300,
): Promise<SwapQuote> {
  const params = new URLSearchParams({
    inputMint,
    outputMint,
    amount,
    slippageBps: String(slippageBps),
    swapMode: "ExactIn",
  });
  const res = await fetch(`${JUP_QUOTE}?${params}`);
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Quote failed: ${err}`);
  }
  return await res.json();
}

export async function getSwapTransaction(
  quoteResponse: SwapQuote,
  userPublicKey: string,
): Promise<string> {
  const res = await fetch(JUP_SWAP, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quoteResponse,
      userPublicKey,
      wrapAndUnwrapSol: true,
      computeUnitPriceMicroLamports: 50000,
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Swap setup failed: ${err}`);
  }
  const data = await res.json();
  return data.swapTransaction as string;
}
