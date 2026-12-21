/**
 * Naira ↔ Crypto conversion module.
 * Fetches live NGN/USD rates and crypto prices to calculate conversion amounts.
 *
 * Flow for Crypto → Naira:
 *   User sells crypto (swap to USDC on Jupiter) → off-ramp via Flutterwave transfer
 *
 * Flow for Naira → Crypto:
 *   User deposits naira via Flutterwave → on-ramp (buy crypto, send to wallet)
 */

import { TOKEN_MINTS, type TokenSymbol, getSwapQuote } from "./jupiter";

const NGN_USD_FALLBACK = 1580;

/** Fetch the current NGN to USD exchange rate. */
export async function getNgnUsdRate(): Promise<number> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    if (!res.ok) return NGN_USD_FALLBACK;
    const data = await res.json();
    return data.rates?.NGN ?? NGN_USD_FALLBACK;
  } catch {
    return NGN_USD_FALLBACK;
  }
}

/** Get the USD price of a token via Jupiter (token → USDC quote). */
export async function getTokenUsdPrice(symbol: TokenSymbol): Promise<number> {
  if (symbol === "USDC" || symbol === "USDT") return 1;

  try {
    // Quote 1 unit of token → USDC to get price
    const decimals = symbol === "SOL" || symbol === "BONK" ? 9 : 6;
    const amount = symbol === "BONK" ? "1000000000" : symbol === "SOL" ? "1000000000" : "1000000";

    const quote = await getSwapQuote(TOKEN_MINTS[symbol], TOKEN_MINTS.USDC, amount);
    const usdValue = Number(quote.outAmount) / 1e6;
    const tokenAmount = Number(amount) / Math.pow(10, decimals);
    return usdValue / tokenAmount;
  } catch {
    return 0;
  }
}

export interface ConversionQuote {
  direction: "crypto-to-naira" | "naira-to-crypto";
  tokenSymbol: TokenSymbol;
  tokenAmount: number;
  ngnAmount: number;
  usdAmount: number;
  ngnUsdRate: number;
  tokenUsdPrice: number;
}

/** Get a conversion quote for crypto ↔ naira. */
export async function getConversionQuote(
  direction: "crypto-to-naira" | "naira-to-crypto",
  tokenSymbol: TokenSymbol,
  amount: number,
): Promise<ConversionQuote> {
  const [ngnUsdRate, tokenUsdPrice] = await Promise.all([
    getNgnUsdRate(),
    getTokenUsdPrice(tokenSymbol),
  ]);

  const usdAmount = direction === "crypto-to-naira"
    ? amount * tokenUsdPrice
    : amount / ngnUsdRate;

  const ngnAmount = direction === "crypto-to-naira"
    ? usdAmount * ngnUsdRate
    : amount;

  const tokenAmount = direction === "crypto-to-naira"
    ? amount
    : usdAmount / tokenUsdPrice;

  return {
    direction,
    tokenSymbol,
    tokenAmount,
    ngnAmount,
    usdAmount,
    ngnUsdRate,
    tokenUsdPrice,
  };
}

/** Format naira amount for display. */
export function formatNgn(amount: number): string {
  return `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** Format crypto amount for display. */
export function formatCrypto(amount: number, symbol: string): string {
  return `${amount.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 6 })} ${symbol}`;
}
