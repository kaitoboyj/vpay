import { HDNodeWallet, Mnemonic } from "ethers";

export interface EvmWallet {
  address: string;
  privateKey: string;
  chainId: number;
  chainName: string;
}

export interface EvmChain {
  id: number;
  name: string;
  shortName: string;
  rpcUrl: string;
  symbol: string;
  derivationPath: string;
}

/** Supported EVM chains with their derivation paths. */
export const EVM_CHAINS: [EvmChain, ...EvmChain[]] = [
  {
    id: 1,
    name: "Ethereum",
    shortName: "ETH",
    rpcUrl: "https://eth.llamarpc.com",
    symbol: "ETH",
    derivationPath: "m/44'/60'/0'/0/0",
  },
  {
    id: 56,
    name: "BNB Smart Chain",
    shortName: "BSC",
    rpcUrl: "https://bsc-dataseed.binance.org",
    symbol: "BNB",
    derivationPath: "m/44'/60'/0'/0/0",
  },
  {
    id: 137,
    name: "Polygon",
    shortName: "MATIC",
    rpcUrl: "https://polygon-rpc.com",
    symbol: "MATIC",
    derivationPath: "m/44'/60'/0'/0/0",
  },
  {
    id: 8453,
    name: "Base",
    shortName: "BASE",
    rpcUrl: "https://mainnet.base.org",
    symbol: "ETH",
    derivationPath: "m/44'/60'/0'/0/0",
  },
];

/**
 * Derive an EVM wallet from a mnemonic.
 * Uses ethers v6 HDNodeWallet with BIP32 + secp256k1.
 */
export function deriveEvmWallet(
  mnemonic: string,
  chain: EvmChain = EVM_CHAINS[0],
): EvmWallet {
  const mnemonicInstance = Mnemonic.fromPhrase(mnemonic);
  const wallet = HDNodeWallet.fromMnemonic(mnemonicInstance, chain.derivationPath);

  return {
    address: wallet.address,
    privateKey: wallet.privateKey,
    chainId: chain.id,
    chainName: chain.name,
  };
}

/** Derive wallets for all supported EVM chains from one mnemonic. */
export function deriveAllEvmWallets(mnemonic: string): EvmWallet[] {
  return EVM_CHAINS.map((chain) => deriveEvmWallet(mnemonic, chain));
}
