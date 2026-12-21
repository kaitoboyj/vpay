import { hmac } from "@noble/hashes/hmac.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import bs58 from "bs58";
import { mnemonicToSeed } from "./mnemonic";

export interface SolanaWallet {
  publicKey: string;
  secretKey: Uint8Array;
}

const SOL_DERIVATION_PATH = "m/44'/501'/0'/0'";

/**
 * SLIP-0010 derivation for ed25519 (used by Solana).
 * All path segments must be hardened.
 */
function slip10Derive(masterSeed: Uint8Array, path: string): Uint8Array {
  const I = hmac.create(sha512, new TextEncoder().encode("ed25519 seed"));
  I.update(masterSeed);
  const digest = I.digest();
  let key = digest.subarray(0, 32);
  let chainCode = digest.subarray(32);

  const segments = path.split("/").slice(1);
  for (const segment of segments) {
    const hardened = segment.includes("'");
    if (!hardened) throw new Error("ed25519 SLIP-0010 requires all hardened segments");
    const index = parseInt(segment.replace(/'/g, "")) + 0x80000000;

    const data = new Uint8Array(37);
    data[0] = 0x00;
    data.set(key, 1);
    const view = new DataView(data.buffer);
    view.setUint32(33, index);

    const h = hmac.create(sha512, chainCode);
    h.update(data);
    const result = h.digest();
    key = result.subarray(0, 32);
    chainCode = result.subarray(32);
  }

  return key;
}

/** Derive a Solana keypair from a BIP39 mnemonic using m/44'/501'/0'/0'. */
export async function deriveSolanaWallet(mnemonic: string): Promise<SolanaWallet> {
  const seed = await mnemonicToSeed(mnemonic);
  const privateKey = slip10Derive(seed, SOL_DERIVATION_PATH);
  const publicKey = ed25519.getPublicKey(privateKey);
  const secretKey = new Uint8Array(64);
  secretKey.set(privateKey);
  secretKey.set(publicKey, 32);

  return {
    publicKey: bs58.encode(publicKey),
    secretKey,
  };
}
