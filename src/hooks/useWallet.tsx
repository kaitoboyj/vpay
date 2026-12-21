import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  generateWallet, importWallet, getAddressSummary, maskAddress,
  type MultiChainWallet, type WalletAddressSummary,
} from "@/lib/wallet";

interface WalletContextValue {
  wallet: MultiChainWallet | null;
  addresses: WalletAddressSummary | null;
  isWalletModalOpen: boolean;
  generating: boolean;
  error: string;
  setWalletModalOpen: (open: boolean) => void;
  createWallet: () => Promise<void>;
  importFromMnemonic: (mnemonic: string) => Promise<void>;
  clearWallet: () => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

const STORAGE_KEY = "vpay_wallet_session";

interface StoredSession {
  mnemonic: string;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<MultiChainWallet | null>(null);
  const [addresses, setAddresses] = useState<WalletAddressSummary | null>(null);
  const [isWalletModalOpen, setWalletModalOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [userId, setUserId] = useState<string | null>(null);

  // Track auth user
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });
    void supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user?.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Load wallet addresses from Supabase on auth
  useEffect(() => {
    if (!userId) {
      setAddresses(null);
      setWallet(null);
      return;
    }
    let active = true;
    void supabase
      .from("profiles")
      .select("preferences")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return;
        const prefs = data.preferences as Record<string, unknown> | null;
        if (prefs?.["wallet_addresses"]) {
          setAddresses(prefs["wallet_addresses"] as WalletAddressSummary);
        }
      });
    return () => { active = false; };
  }, [userId]);

  // Restore mnemonic from sessionStorage (survives page refresh, cleared on tab close)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const session = JSON.parse(raw) as StoredSession;
      if (session.mnemonic) {
        void importWallet(session.mnemonic).then((w) => {
          setWallet(w);
          setAddresses(getAddressSummary(w));
        }).catch(() => {
          sessionStorage.removeItem(STORAGE_KEY);
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const persistAddresses = useCallback(async (summary: WalletAddressSummary) => {
    if (!userId) return;
    await supabase
      .from("profiles")
      .update({ preferences: { wallet_addresses: { ...summary } } })
      .eq("id", userId);
  }, [userId]);

  const createWallet = useCallback(async () => {
    setGenerating(true);
    setError("");
    try {
      const w = await generateWallet(128);
      const summary = getAddressSummary(w);
      setWallet(w);
      setAddresses(summary);
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ mnemonic: w.mnemonic } satisfies StoredSession));
      await persistAddresses(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate wallet.");
    } finally {
      setGenerating(false);
    }
  }, [persistAddresses]);

  const importFromMnemonic = useCallback(async (mnemonic: string) => {
    setGenerating(true);
    setError("");
    try {
      const w = await importWallet(mnemonic);
      const summary = getAddressSummary(w);
      setWallet(w);
      setAddresses(summary);
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ mnemonic: w.mnemonic } satisfies StoredSession));
      await persistAddresses(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import wallet.");
      throw err;
    } finally {
      setGenerating(false);
    }
  }, [persistAddresses]);

  const clearWallet = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setWallet(null);
    setAddresses(null);
  }, []);

  const value = useMemo<WalletContextValue>(() => ({
    wallet, addresses, isWalletModalOpen, generating, error,
    setWalletModalOpen, createWallet, importFromMnemonic, clearWallet,
  }), [wallet, addresses, isWalletModalOpen, generating, error, createWallet, importFromMnemonic, clearWallet]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}

export { maskAddress };
