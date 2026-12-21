import { HDKey } from "@scure/bip32";
import { p2tr, TEST_NETWORK } from "@scure/btc-signer";
import { mnemonicToSeed } from "./mnemonic";

export interface BitcoinWallet {
  address: string;
  publicKey: Uint8Array;
  derivationPath: string;
}

const BTC_DERIVATION_PATH_TAPROOT = "m/86'/0'/0'/0/0";

/**
 * Derive a Bitcoin wallet from a BIP39 mnemonic.
 * Uses Taproot (bech32m) per BIP86 for modern, cheaper transactions.
 */
export async function deriveBitcoinWallet(
  mnemonic: string,
  network: "mainnet" | "testnet" = "mainnet",
): Promise<BitcoinWallet> {
  const seed = await mnemonicToSeed(mnemonic);
  const hdkey = HDKey.fromMasterSeed(seed);
  const child = hdkey.derive(BTC_DERIVATION_PATH_TAPROOT);

  if (!child.publicKey) throw new Error("Failed to derive Bitcoin public key");

  // Taproot uses x-only public key (32 bytes, strip the 1-byte prefix from compressed key)
  const xOnlyPubKey = child.publicKey.slice(1);

  // p2tr returns a P2Ret object with an address field
  const payment = p2tr(
    xOnlyPubKey,
    undefined,
    network === "testnet" ? TEST_NETWORK : undefined,
  );

  return {
    address: payment.address ?? "",
    publicKey: child.publicKey,
    derivationPath: BTC_DERIVATION_PATH_TAPROOT,
  };
}
