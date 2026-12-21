import * as bip39 from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";

/** Generate a new BIP39 mnemonic phrase (12 words by default, 24 if strength=256). */
export function generateMnemonic(strength: 128 | 256 = 128): string {
  return bip39.generateMnemonic(wordlist, strength);
}

/** Validate that a string is a well-formed BIP39 mnemonic. */
export function validateMnemonic(mnemonic: string): boolean {
  return bip39.validateMnemonic(mnemonic.trim().replace(/\s+/g, " "), wordlist);
}

/** Convert a mnemonic phrase to a 64-byte seed (browser-safe, no Buffer). */
export async function mnemonicToSeed(mnemonic: string): Promise<Uint8Array> {
  return bip39.mnemonicToSeed(mnemonic.trim().replace(/\s+/g, " "));
}
