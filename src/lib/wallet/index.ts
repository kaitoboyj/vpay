import { generateMnemonic, validateMnemonic } from "./mnemonic";
import { deriveSolanaWallet, type SolanaWallet } from "./solana";
import { deriveEvmWallet, deriveAllEvmWallets, EVM_CHAINS, type EvmWallet } from "./evm";
import { deriveBitcoinWallet, type BitcoinWallet } from "./bitcoin";

export type WalletType = "solana" | "evm" | "bitcoin";

export interface MultiChainWallet {
  mnemonic: string;
  solana: SolanaWallet;
  evm: EvmWallet[];
  bitcoin: BitcoinWallet;
}

export interface WalletAddressSummary {
  solana: string;
  ethereum: string;
  bsc: string;
  polygon: string;
  base: string;
  bitcoin: string;
}

/**
 * Generate a new multi-chain wallet from a fresh mnemonic.
 * Derives addresses for Solana, all EVM chains, and Bitcoin.
 */
export async function generateWallet(strength: 128 | 256 = 128): Promise<MultiChainWallet> {
  const mnemonic = generateMnemonic(strength);
  return deriveAllChains(mnemonic);
}

/**
 * Import an existing wallet from a mnemonic phrase.
 * Validates the mnemonic then derives all chain addresses.
 */
export async function importWallet(mnemonic: string): Promise<MultiChainWallet> {
  const cleaned = mnemonic.trim().replace(/\s+/g, " ");
  if (!validateMnemonic(cleaned)) {
    throw new Error("Invalid recovery phrase. Please check your 12 or 24 words and try again.");
  }
  return deriveAllChains(cleaned);
}

/**
 * Derive all chain wallets from a mnemonic.
 * @internal
 */
async function deriveAllChains(mnemonic: string): Promise<MultiChainWallet> {
  const [solana, evm, bitcoin] = await Promise.all([
    deriveSolanaWallet(mnemonic),
    Promise.resolve(deriveAllEvmWallets(mnemonic)),
    deriveBitcoinWallet(mnemonic),
  ]);

  return { mnemonic, solana, evm, bitcoin };
}

/** Get a summary of public addresses only (safe to store in database). */
export function getAddressSummary(wallet: MultiChainWallet): WalletAddressSummary {
  const getEvm = (chainId: number) =>
    wallet.evm.find((w) => w.chainId === chainId)?.address ?? "";

  return {
    solana: wallet.solana.publicKey,
    ethereum: getEvm(1),
    bsc: getEvm(56),
    polygon: getEvm(137),
    base: getEvm(8453),
    bitcoin: wallet.bitcoin.address,
  };
}

/** Mask an address for display (e.g. 0x1234...5678). */
export function maskAddress(address: string, prefix = 6, suffix = 4): string {
  if (!address) return "";
  if (address.length <= prefix + suffix) return address;
  return `${address.slice(0, prefix)}…${address.slice(-suffix)}`;
}

/** Get the derivation path for a single EVM chain by id. */
export function getEvmChain(chainId: number) {
  return EVM_CHAINS.find((c) => c.id === chainId);
}

/** Derive just the Solana wallet (for quick single-chain operations). */
export async function getSolanaWallet(mnemonic: string): Promise<SolanaWallet> {
  return deriveSolanaWallet(mnemonic);
}

/** Derive just one EVM wallet. */
export function getEvmWallet(mnemonic: string, chainId: number = 1): EvmWallet | undefined {
  const chain = EVM_CHAINS.find((c) => c.id === chainId);
  if (!chain) return undefined;
  return deriveEvmWallet(mnemonic, chain);
}

/** Derive just the Bitcoin wallet. */
export async function getBitcoinWallet(mnemonic: string): Promise<BitcoinWallet> {
  return deriveBitcoinWallet(mnemonic);
}

export { EVM_CHAINS } from "./evm";
export { generateMnemonic, validateMnemonic } from "./mnemonic";
export type { SolanaWallet } from "./solana";
export type { EvmWallet, EvmChain } from "./evm";
export type { BitcoinWallet } from "./bitcoin";
