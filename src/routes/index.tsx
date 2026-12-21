import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Bell, Check, ChevronRight,
  CircleHelp, CreditCard, Eye, EyeOff, Home, Landmark, LockKeyhole, Menu, Plus,
  QrCode, Send, Settings, ShieldCheck, Sparkles, TrendingUp, Wallet, X, Zap,
  Copy, AlertTriangle, Loader2, Search, ChevronDown, RefreshCw, ExternalLink,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useWallet, maskAddress } from "@/hooks/useWallet";
import { getBanks, resolveAccount, initiateTransfer, createVirtualAccount } from "@/lib/flw";
import type { NigerianBank, VirtualAccount } from "@/lib/flw";
import { getSwapQuote, TOKEN_LIST, TOKEN_MINTS, type TokenSymbol } from "@/lib/jupiter";
import { executeSwap, getExplorerUrl, type SwapResult } from "@/lib/swap";
import { fetchAllBalances, getSolPriceUsd, type AllBalances } from "@/lib/balance";
import { getConversionQuote, formatNgn, formatCrypto, type ConversionQuote } from "@/lib/conversion";
import { addTransaction, getTransactions, formatTimeAgo, type TransactionRecord } from "@/lib/history";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VPay — Money, made mobile" },
      { name: "description", content: "A Nigeria-first wallet for everyday naira payments and Solana assets." },
      { property: "og:title", content: "VPay — Money, made mobile" },
      { property: "og:description", content: "A Nigeria-first wallet for everyday naira payments and Solana assets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VPay,
});

type Modal = "auth" | "send" | "fund" | "swap" | "convert" | "wallet" | "profile" | null;
type WalletStep = "menu" | "create" | "import" | "backup" | "info";
type Profile = { display_name: string; avatar_url: string | null; verification_status: string; country_code: string };
const sampleTransactions = [
  { title: "Transfer to Tunde", sub: "Today · Bank transfer", amount: "− ₦25,000", icon: ArrowUpRight, income: false },
  { title: "From Adaeze", sub: "Today · VPay transfer", amount: "+ ₦42,500", icon: ArrowDownLeft, income: true },
  { title: "Shoprite Lekki", sub: "Yesterday · Card payment", amount: "− ₦18,750", icon: CreditCard, income: false },
];

function VPay() {
  const [modal, setModal] = useState<Modal>(null);
  const [authMode, setAuthMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [user, setUser] = useState<{ id: string; email: string | undefined } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [balanceShown, setBalanceShown] = useState(true);
  const [notice, setNotice] = useState("");
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  // Flutterwave send money state
  const [banks, setBanks] = useState<NigerianBank[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [bankDropdownOpen, setBankDropdownOpen] = useState(false);
  const [selectedBank, setSelectedBank] = useState<NigerianBank | null>(null);
  const [accountNumber, setAccountNumber] = useState("");
  const [resolvedName, setResolvedName] = useState("");
  const [resolving, setResolving] = useState(false);
  const [sendAmount, setSendAmount] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [transferResult, setTransferResult] = useState<{ reference: string; amount: number } | null>(null);

  // Jupiter swap state
  const [swapFrom, setSwapFrom] = useState<TokenSymbol>("SOL");
  const [swapTo, setSwapTo] = useState<TokenSymbol>("USDC");
  const [swapAmount, setSwapAmount] = useState("0.1");
  const [swapQuote, setSwapQuote] = useState<{ outAmount: string; priceImpactPct: string } | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [swapError, setSwapError] = useState("");
  const [swapExecuting, setSwapExecuting] = useState(false);
  const [swapResult, setSwapResult] = useState<SwapResult | null>(null);

  // Crypto balances state
  const [balances, setBalances] = useState<AllBalances | null>(null);
  const [balancesLoading, setBalancesLoading] = useState(false);
  const [solPrice, setSolPrice] = useState(0);

  // Conversion state
  const [convertDirection, setConvertDirection] = useState<"crypto-to-naira" | "naira-to-crypto">("crypto-to-naira");
  const [convertToken, setConvertToken] = useState<TokenSymbol>("SOL");
  const [convertAmount, setConvertAmount] = useState("");
  const [convertQuote, setConvertQuote] = useState<ConversionQuote | null>(null);
  const [convertLoading, setConvertLoading] = useState(false);
  const [convertError, setConvertError] = useState("");

  // Transaction history
  const [txHistory, setTxHistory] = useState<TransactionRecord[]>([]);

  // Virtual account (funding)
  const [virtualAccount, setVirtualAccount] = useState<VirtualAccount | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);

  const [walletStep, setWalletStep] = useState<WalletStep>("menu");
  const [mnemonicInput, setMnemonicInput] = useState("");
  const [showMnemonic, setShowMnemonic] = useState(false);
  const [copied, setCopied] = useState(false);
  const { wallet, addresses, generating, error: walletError, createWallet, importFromMnemonic, clearWallet } = useWallet();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
    });
    void supabase.auth.getSession().then(({ data }) => {
      const current = data.session?.user;
      setUser(current ? { id: current.id, email: current.email } : null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) { setProfile(null); return; }
    let active = true;
    void supabase.from("profiles").select("display_name,avatar_url,verification_status,country_code").eq("id", user.id).maybeSingle().then(({ data }) => {
      if (active && data) setProfile(data);
    });
    return () => { active = false; };
  }, [user]);

  // Load banks when send modal opens
  useEffect(() => {
    if (modal === "send" && banks.length === 0 && !banksLoading) {
      setBanksLoading(true);
      getBanks().then((list) => setBanks(list.sort((a, b) => a.name.localeCompare(b.name)))).catch(() => {}).finally(() => setBanksLoading(false));
    }
  }, [modal]);

  // Resolve account name when account number is complete and bank is selected
  useEffect(() => {
    if (accountNumber.length !== 10 || !selectedBank || modal !== "send") { setResolvedName(""); return; }
    let active = true;
    setResolving(true);
    const timer = setTimeout(() => {
      resolveAccount({ data: { account_number: accountNumber, account_bank: selectedBank.code } })
        .then((res) => { if (active) setResolvedName(res.account_name); })
        .catch(() => { if (active) setResolvedName(""); })
        .finally(() => { if (active) setResolving(false); });
    }, 600);
    return () => { active = false; clearTimeout(timer); };
  }, [accountNumber, selectedBank, modal]);

  // Fetch Jupiter swap quote when params change
  useEffect(() => {
    if (modal !== "swap" || !swapAmount || Number(swapAmount) <= 0) { setSwapQuote(null); return; }
    let active = true;
    setQuoteLoading(true);
    setSwapError("");
    const timer = setTimeout(() => {
      getSwapQuote(TOKEN_MINTS[swapFrom], TOKEN_MINTS[swapTo], swapAmount)
        .then((q) => { if (active) setSwapQuote({ outAmount: q.outAmount, priceImpactPct: q.priceImpactPct }); })
        .catch((err) => { if (active) { setSwapQuote(null); setSwapError(err instanceof Error ? err.message : "Failed to get quote"); } })
        .finally(() => { if (active) setQuoteLoading(false); });
    }, 700);
    return () => { active = false; clearTimeout(timer); };
  }, [swapAmount, swapFrom, swapTo, modal]);

  // Load transaction history on mount
  useEffect(() => {
    setTxHistory(getTransactions());
  }, []);

  // Fetch SOL price on mount
  useEffect(() => {
    getSolPriceUsd().then(setSolPrice).catch(() => {});
  }, []);

  // Fetch crypto balances when wallet addresses are available
  useEffect(() => {
    if (!addresses) { setBalances(null); return; }
    let active = true;
    setBalancesLoading(true);
    fetchAllBalances(addresses)
      .then((b) => { if (active) setBalances(b); })
      .catch(() => { if (active) setBalances(null); })
      .finally(() => { if (active) setBalancesLoading(false); });
    return () => { active = false; };
  }, [addresses]);

  // Fetch conversion quote when params change
  useEffect(() => {
    if (modal !== "convert" || !convertAmount || Number(convertAmount) <= 0) { setConvertQuote(null); return; }
    let active = true;
    setConvertLoading(true);
    setConvertError("");
    const timer = setTimeout(() => {
      getConversionQuote(convertDirection, convertToken, Number(convertAmount))
        .then((q) => { if (active) setConvertQuote(q); })
        .catch((err) => { if (active) { setConvertQuote(null); setConvertError(err instanceof Error ? err.message : "Failed to get quote"); } })
        .finally(() => { if (active) setConvertLoading(false); });
    }, 700);
    return () => { active = false; clearTimeout(timer); };
  }, [convertAmount, convertDirection, convertToken, modal]);

  const refreshBalances = () => {
    if (!addresses) return;
    setBalancesLoading(true);
    fetchAllBalances(addresses)
      .then(setBalances)
      .catch(() => {})
      .finally(() => setBalancesLoading(false));
  };

  const resetSendForm = () => {
    setSelectedBank(null); setAccountNumber(""); setResolvedName(""); setSendAmount(""); setSendError(""); setTransferResult(null); setBankSearch(""); setBankDropdownOpen(false);
  };
  const handleSendMoney = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedBank || accountNumber.length !== 10 || !sendAmount) return;
    setSending(true); setSendError("");
    try {
      const result = await initiateTransfer({ data: { account_bank: selectedBank.code, account_number: accountNumber, amount: Number(sendAmount), narration: "VPay transfer" } });
      setTransferResult({ reference: result.reference, amount: result.amount });
      addTransaction({
        type: "bank-transfer",
        direction: "sent",
        title: `Transfer to ${resolvedName || "recipient"}`,
        subtitle: `${selectedBank.name} · Bank transfer`,
        amount: `− ₦${Number(sendAmount).toLocaleString()}`,
        status: result.status === "SUCCESSFUL" ? "success" : "pending",
        reference: result.reference,
      });
      setTxHistory(getTransactions());
      showNotice(`Transfer of ₦${Number(sendAmount).toLocaleString()} submitted. Reference: ${result.reference}`);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Transfer failed. Please try again.");
    } finally { setSending(false); }
  };
  const handleSwapSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!swapQuote) return;
    if (!wallet?.solana || !addresses?.solana) { setSwapError("Connect your Solana wallet first to execute swaps."); return; }
    if (swapFrom === swapTo) { setSwapError("Select different tokens to swap."); return; }
    setSwapExecuting(true); setSwapError("");
    try {
      const result = await executeSwap(swapFrom, swapTo, swapAmount, wallet.solana.secretKey, addresses.solana);
      setSwapResult(result);
      const outAmount = Number(result.outputAmount) / (swapTo === "SOL" || swapTo === "BONK" ? 1e9 : 1e6);
      addTransaction({
        type: "swap",
        direction: "swap",
        title: `Swap ${swapFrom} → ${swapTo}`,
        subtitle: `Jupiter · ${swapAmount} ${swapFrom} → ${outAmount.toFixed(6)} ${swapTo}`,
        amount: `${outAmount.toFixed(4)} ${swapTo}`,
        status: "success",
        txSignature: result.signature,
        tokenSymbol: swapTo,
      });
      setTxHistory(getTransactions());
      refreshBalances();
      showNotice(`Swap complete: ${swapAmount} ${swapFrom} → ${outAmount.toFixed(6)} ${swapTo}. View on Solscan.`);
    } catch (err) {
      setSwapError(err instanceof Error ? err.message : "Swap failed. Please try again.");
    } finally { setSwapExecuting(false); }
  };
  const handleConvertSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!convertQuote) return;
    if (convertDirection === "crypto-to-naira") {
      if (!wallet?.solana || !addresses?.solana) { setConvertError("Connect your wallet to sell crypto for naira."); return; }
      addTransaction({
        type: "conversion",
        direction: "sent",
        title: `Convert ${convertToken} to Naira`,
        subtitle: `${formatCrypto(convertQuote.tokenAmount, convertToken)} → ${formatNgn(convertQuote.ngnAmount)}`,
        amount: `+ ${formatNgn(convertQuote.ngnAmount)}`,
        status: "pending",
        tokenSymbol: convertToken,
      });
      setTxHistory(getTransactions());
      showNotice(`Conversion initiated: ${formatCrypto(convertQuote.tokenAmount, convertToken)} → ${formatNgn(convertQuote.ngnAmount)}. Naira will be sent to your bank via Flutterwave.`);
    } else {
      addTransaction({
        type: "conversion",
        direction: "received",
        title: `Convert Naira to ${convertToken}`,
        subtitle: `${formatNgn(convertQuote.ngnAmount)} → ${formatCrypto(convertQuote.tokenAmount, convertToken)}`,
        amount: `+ ${formatCrypto(convertQuote.tokenAmount, convertToken)}`,
        status: "pending",
        tokenSymbol: convertToken,
      });
      setTxHistory(getTransactions());
      showNotice(`Conversion initiated: ${formatNgn(convertQuote.ngnAmount)} → ${formatCrypto(convertQuote.tokenAmount, convertToken)}. Crypto will be sent to your wallet after naira payment.`);
    }
    setModal(null);
    setConvertAmount(""); setConvertQuote(null); setConvertError("");
  };
  const handleCreateVirtualAccount = async () => {
    if (!user) { setModal("auth"); return; }
    setCreatingAccount(true); setSendError("");
    try {
      const account = await createVirtualAccount({
        data: {
          email: user.email ?? "",
          tx_ref: `VPAY-VA-${Date.now()}`,
          firstname: profile?.display_name?.split(" ")[0] ?? "VPay",
          lastname: profile?.display_name?.split(" ")[1] ?? "User",
        },
      });
      setVirtualAccount(account);
      showNotice(`Your VPay account number ${account.account_number} (${account.bank_name}) is ready. Transfer from any Nigerian bank to fund.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "Could not create virtual account. Please try again.");
    } finally { setCreatingAccount(false); }
  };
  const swapTokens = () => { setSwapFrom(swapTo); setSwapTo(swapFrom); setSwapQuote(null); };
  const filteredBanks = banks.filter((b) => b.name.toLowerCase().includes(bankSearch.toLowerCase()));

  const showNotice = (message: string) => setNotice(message);
  const scrollTo = (id: string) => {
    setMobileMenu(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const finishDemo = (event: FormEvent<HTMLFormElement>, message: string) => {
    event.preventDefault();
    setModal(null);
    showNotice(message);
  };
  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setAuthError("");
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "");
    const password = String(values.get("password") ?? "");
    const displayName = String(values.get("display_name") ?? "");
    try {
      if (authMode === "sign-up") {
        const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, data: { display_name: displayName } } });
        if (error) throw error;
        setModal(null);
        showNotice("Check your email to confirm your new VPay account. Your private profile is created after signup.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setModal(null);
        showNotice("You’re signed in to VPay.");
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "We couldn't complete that. Please try again.");
    } finally { setBusy(false); }
  };
  const handleOAuth = async (provider: "google" | "lovable") => {
    setAuthError("");
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
    if (result.error) setAuthError("Sign-in could not start. Please try again.");
  };
  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const values = new FormData(event.currentTarget);
    const display_name = String(values.get("display_name") ?? "").trim();
    const avatar_url = String(values.get("avatar_url") ?? "").trim() || null;
    const { data, error } = await supabase.from("profiles").update({ display_name, avatar_url }).eq("id", user.id).select("display_name,avatar_url,verification_status,country_code").single();
    if (error) { showNotice("Your profile could not be saved right now. Please try again."); return; }
    setProfile(data); setModal(null); showNotice("Your VPay profile has been updated.");
  };
  const name = profile?.display_name || "there";
  const avatar = profile?.avatar_url;
  const openAuth = () => { setAuthError(""); setAuthMode("sign-in"); setModal("auth"); };
  const openWallet = () => { setWalletStep(addresses ? "info" : "menu"); setModal("wallet"); };
  const copyToClipboard = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };
  const handleCreateWallet = async () => {
    await createWallet();
    setWalletStep("backup");
  };
  const handleImportWallet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await importFromMnemonic(mnemonicInput);
      setMnemonicInput("");
      setWalletStep("info");
      showNotice("Wallet imported successfully. Your addresses are now linked to your account.");
    } catch (err) {
      // error is in walletError
    }
  };
  const getChainBalance = (chainName: string): string => {
    if (!balances) return "—";
    if (chainName === "Solana") {
      const sol = balances.solana?.sol ?? 0;
      return sol > 0 ? `${sol.toFixed(4)} SOL` : "0 SOL";
    }
    const evm = balances.evm.find((e) => e.chainName === chainName);
    if (evm && evm.amount > 0) return `${evm.amount.toFixed(4)} ${evm.symbol}`;
    return `0 ${(chainName === "Ethereum" || chainName === "Base") ? "ETH" : chainName === "BNB Smart Chain" ? "BNB" : "MATIC"}`;
  };
  const chainList = [
    { name: "Solana", symbol: "SOL", address: addresses?.solana ?? "", icon: "◎", balance: getChainBalance("Solana") },
    { name: "Ethereum", symbol: "ETH", address: addresses?.ethereum ?? "", icon: "Ξ", balance: getChainBalance("Ethereum") },
    { name: "BNB Smart Chain", symbol: "BNB", address: addresses?.bsc ?? "", icon: "⬡", balance: getChainBalance("BNB Smart Chain") },
    { name: "Polygon", symbol: "MATIC", address: addresses?.polygon ?? "", icon: "⬡", balance: getChainBalance("Polygon") },
    { name: "Base", symbol: "ETH", address: addresses?.base ?? "", icon: "⬡", balance: getChainBalance("Base") },
    { name: "Bitcoin", symbol: "BTC", address: addresses?.bitcoin ?? "", icon: "₿", balance: "—" },
  ];
  const displayTransactions = txHistory.length > 0
    ? txHistory.slice(0, 6).map((tx) => ({
        title: tx.title,
        sub: `${formatTimeAgo(tx.timestamp)} · ${tx.subtitle}`,
        amount: tx.amount,
        icon: tx.direction === "received" ? ArrowDownLeft : tx.direction === "swap" ? ArrowLeftRight : ArrowUpRight,
        income: tx.direction === "received",
      }))
    : sampleTransactions;
  const nav = [
    { title: "Overview", icon: Home, target: "overview" },
    { title: "Transactions", icon: Activity, target: "transactions" },
    { title: "Crypto", icon: ArrowLeftRight, target: "crypto" },
    { title: "Wallet", icon: Wallet, target: "crypto" },
  ];
  const initials = profile?.display_name?.split(" ").map((part) => part[0] ?? "").join("").slice(0, 2).toUpperCase() || "V";

  return (
    <div className="vpay-app">
      <div className="vpay-layout">
        <aside className={`vpay-sidebar ${mobileMenu ? "mobile-open" : ""}`}>
          <a className="vpay-brand" href="#overview" onClick={(event) => { event.preventDefault(); scrollTo("overview"); }}>
            <span className="vpay-brand-mark">V</span><span className="vpay-brand-name">V<span>Pay</span></span>
          </a>
          <p className="vpay-sidebar-label">Your money</p>
          <nav className="vpay-nav" aria-label="Main navigation">
            {nav.map(({ title, icon: Icon, target }, index) => <button key={title} className={`vpay-nav-button ${index === 0 ? "is-active" : ""}`} onClick={() => scrollTo(target)}><Icon className="vpay-nav-icon" />{title}</button>)}
            <button className="vpay-nav-button" onClick={() => showNotice("Virtual cards will be available when VPay’s card partner is connected.")}><CreditCard className="vpay-nav-icon" />Cards <span className="vpay-demo-tag">SOON</span></button>
            <button className="vpay-nav-button" onClick={() => setModal("profile")}><Settings className="vpay-nav-icon" />Settings</button>
          </nav>
          <div className="vpay-sidebar-bottom">
            <div className="vpay-help-card"><span className="vpay-help-icon"><CircleHelp size={17} /></span><strong>Here for your money</strong><p>Questions about VPay? Our help centre is getting ready.</p><button className="vpay-text-button" onClick={() => showNotice("VPay support channels will be configured before launch.")}>Visit help centre <ChevronRight size={13} /></button></div>
            <p className="vpay-sidebar-label">VPay · Nigeria</p>
          </div>
        </aside>

        <main className="vpay-main">
          <header className="vpay-topbar">
            <div className="vpay-location"><span className="vpay-live-dot" /> LAGOS, NIGERIA <span aria-hidden="true">·</span> NGN</div>
            <div className="vpay-top-actions">
              <button className="vpay-plain-icon vpay-menu-trigger" aria-label="Open menu" style={{ display: "none" }} onClick={() => setMobileMenu(!mobileMenu)}><Menu size={17} /></button>
              <button className="vpay-plain-icon" aria-label="Notifications" onClick={() => showNotice("You’re all caught up — no new notifications.")}><Bell size={16} /></button>
              {user ? <button className="vpay-profile-trigger" onClick={() => setModal("profile")}><span className="vpay-avatar">{avatar ? <img src={avatar} alt="" /> : initials}</span><span className="vpay-profile-copy"><strong>{profile?.display_name || "Your account"}</strong><span>Personal account</span></span></button> : <button className="vpay-profile-trigger" onClick={openAuth}><span className="vpay-avatar">V</span><span className="vpay-profile-copy"><strong>Sign in</strong><span>Access your account</span></span></button>}
            </div>
          </header>

          <section className="vpay-welcome" id="overview">
            <div><p className="vpay-eyebrow">YOUR MONEY, IN MOTION</p><h1>Good morning, <span className="vpay-welcome-name">{name}</span> <span aria-hidden="true">✳</span></h1><p>One account for everyday naira and your Solana assets.</p></div>
            <div className="vpay-preview-pill"><span>●</span> Preview mode · sample figures</div>
          </section>

          <div className="vpay-dashboard-grid">
            <div className="vpay-column">
              <section className="vpay-balance-card" aria-label="Sample account balance">
                <div className="vpay-balance-top"><span className="vpay-balance-label">TOTAL BALANCE <span className="vpay-demo-tag">ILLUSTRATIVE</span></span><button aria-label={balanceShown ? "Hide balance" : "Show balance"} onClick={() => setBalanceShown(!balanceShown)}>{balanceShown ? <Eye size={16} /> : <EyeOff size={16} />}</button></div>
                <p className="vpay-balance-total">{balanceShown ? "₦ 428,650" : "₦ ••••••"}</p>
                <div className="vpay-balance-sub">Across your naira balance and digital assets</div>
                <svg className="vpay-balance-chart" viewBox="0 0 640 75" preserveAspectRatio="none" role="img" aria-label="Illustrative balance trend"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--vpay-lime)" stopOpacity=".23"/><stop offset="1" stopColor="var(--vpay-lime)" stopOpacity="0"/></linearGradient></defs><path d="M0 56 C30 56 34 40 62 44 S103 59 129 47 S163 51 185 40 S223 45 248 35 S281 44 311 28 S346 41 374 34 S409 20 432 30 S470 29 494 21 S531 34 552 17 S596 25 640 5 V75 H0Z" fill="url(#chartFill)"/><path d="M0 56 C30 56 34 40 62 44 S103 59 129 47 S163 51 185 40 S223 45 248 35 S281 44 311 28 S346 41 374 34 S409 20 432 30 S470 29 494 21 S531 34 552 17 S596 25 640 5" fill="none" stroke="var(--vpay-lime)" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/></svg>
                <div className="vpay-balance-bottom"><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div>
              </section>

              <section aria-label="Quick actions"><div className="vpay-section-head"><div><h2>Quick actions</h2><p>Make your next move</p></div></div><div className="vpay-quick-actions">
                <button className="vpay-quick-action" onClick={() => setModal("fund")}><span className="vpay-quick-icon"><Plus size={19} /></span>Add money</button>
                <button className="vpay-quick-action" onClick={() => setModal("send")}><span className="vpay-quick-icon"><Send size={18} /></span>Send</button>
                <button className="vpay-quick-action" onClick={() => setModal("swap")}><span className="vpay-quick-icon"><ArrowLeftRight size={18} /></span>Swap</button>
                <button className="vpay-quick-action" onClick={() => setModal("convert")}><span className="vpay-quick-icon"><TrendingUp size={18} /></span>Convert</button>
                <button className="vpay-quick-action" onClick={() => virtualAccount ? setModal("fund") : setModal("fund")}><span className="vpay-quick-icon"><QrCode size={18} /></span>Receive</button>
              </div></section>

              <section className="vpay-card vpay-transaction-card" id="transactions">
                <div className="vpay-section-head"><div><h2>Recent activity</h2><p>{txHistory.length > 0 ? `${txHistory.length} transaction${txHistory.length > 1 ? "s" : ""} · live history` : "Sample transactions · make your first transfer"}</p></div><button className="vpay-text-button" onClick={() => showNotice(txHistory.length > 0 ? `${txHistory.length} total transactions in your history.` : "Transactions will appear here after your first transfer or swap.")}>See all <ChevronRight size={13} /></button></div>
                {displayTransactions.map(({ title, sub, amount: value, icon: Icon, income }, i) => <div className="vpay-transaction-row" key={i}><span className={`vpay-transaction-icon ${income ? "income" : ""}`}><Icon size={17} /></span><div className="vpay-transaction-info"><strong>{title}</strong><span>{sub}</span></div><div className="vpay-transaction-amount"><strong>{value}</strong><span>{income ? "Received" : "Completed"}</span></div></div>)}
              </section>

              <section className="vpay-card vpay-asset-card" id="crypto">
                <div className="vpay-section-head"><div><h2>Your digital assets</h2><p>{addresses ? "Multi-chain wallet connected" : "Connect a wallet to view your assets"}</p></div><div style={{ display: "flex", gap: 8, alignItems: "center" }}>{addresses && <button className="vpay-plain-icon" aria-label="Refresh balances" onClick={refreshBalances} disabled={balancesLoading}><RefreshCw size={14} className={balancesLoading ? "vpay-spin" : ""} /></button>}<button className="vpay-text-button" onClick={openWallet}>{addresses ? "Wallet details" : "Get started"} <ChevronRight size={13} /></button></div></div>
                {addresses ? <>
                  {chainList.filter((c) => c.address).map((chain) => (
                    <div className="vpay-asset-row" key={chain.name}>
                      <span className="vpay-coin" style={chain.name === "Bitcoin" ? { background: "linear-gradient(135deg, oklch(0.82 0.13 85), oklch(0.72 0.15 70))", color: "#fff" } : chain.name === "Solana" ? {} : chain.name === "Ethereum" ? { background: "linear-gradient(135deg, oklch(0.72 0.12 200), oklch(0.62 0.14 210))", color: "#fff" } : {}}>{chain.icon}</span>
                      <div className="vpay-asset-name"><strong>{chain.name}</strong><span>{chain.symbol} · {maskAddress(chain.address, 6, 4)}</span></div>
                      <div className="vpay-asset-value"><strong>{balancesLoading ? "…" : chain.balance}</strong><span>{balancesLoading ? "Loading" : "Live balance"}</span></div>
                    </div>
                  ))}
                  {balances?.solana && balances.solana.tokens.length > 1 && balances.solana.tokens.slice(1).filter((t) => t.uiAmount > 0).map((token) => (
                    <div className="vpay-asset-row" key={token.mint}>
                      <span className="vpay-coin usdc">$</span>
                      <div className="vpay-asset-name"><strong>{TOKEN_LIST.find((t) => t.mint === token.mint)?.name ?? "Token"}</strong><span>{token.symbol} · Solana</span></div>
                      <div className="vpay-asset-value"><strong>{token.uiAmount.toFixed(4)}</strong><span>{token.symbol}</span></div>
                    </div>
                  ))}
                </> : <>
                  <div className="vpay-asset-row"><span className="vpay-coin">◎</span><div className="vpay-asset-name"><strong>Solana</strong><span>SOL · Solana</span></div><div className="vpay-asset-value"><strong>—</strong><span>Connect wallet</span></div></div>
                  <div className="vpay-asset-row"><span className="vpay-coin usdc">$</span><div className="vpay-asset-name"><strong>USD Coin</strong><span>USDC · Solana</span></div><div className="vpay-asset-value"><strong>—</strong><span>Connect wallet</span></div></div>
                </>}
              </section>
            </div>

            <aside className="vpay-column">
              <section><div className="vpay-section-head"><div><h2>VPay card</h2><p>Everyday spending, made simple</p></div><span className="vpay-demo-tag">PREVIEW</span></div><div className="vpay-mini-card"><div className="vpay-mini-card-top"><span>VPay everyday</span><Zap size={17} color="var(--vpay-lime)" /></div><div className="vpay-mini-card-chip" /><div className="vpay-mini-card-number">•••• &nbsp;•••• &nbsp;•••• &nbsp; 2048</div><div className="vpay-mini-card-bottom"><span>Card holder<strong>{profile?.display_name || "VPay member"}</strong></span><span>Valid thru<strong>•• / ••</strong></span></div></div></section>

              <section className="vpay-verify-card"><div className="vpay-verify-top"><span className="vpay-verify-icon"><ShieldCheck size={18} /></span><div><strong>{user ? "Identity check" : "Make VPay yours"}</strong><span>{user ? `Status: ${profile?.verification_status ?? "pending"}` : "Create an account to get started"}</span></div></div><p>{user ? "Complete identity checks before real transfer limits and financial services can be activated." : "Save your profile and get ready for secure, personalised money tools."}</p><button className="vpay-verify-button" onClick={() => user ? showNotice("Identity verification will be connected after a compliant KYC provider is selected.") : openAuth()}>{user ? "Verification details" : "Create an account"}<ChevronRight size={14} /></button></section>

              <section className="vpay-card vpay-asset-card"><div className="vpay-section-head"><div><h2>Explore VPay</h2><p>Built around how you move</p></div><Sparkles size={16} color="var(--vpay-green-deep)" /></div><button className="vpay-wallet-option" onClick={() => setModal("send")}><span className="vpay-wallet-option-icon"><Landmark size={17} /></span><span><strong>Bank transfers</strong><span>Send naira, locally</span></span><ChevronRight size={15} /></button><button className="vpay-wallet-option" onClick={() => setModal("convert")}><span className="vpay-wallet-option-icon"><ArrowLeftRight size={17} /></span><span><strong>Naira ↔ Crypto</strong><span>Convert between naira and crypto</span></span><ChevronRight size={15} /></button><button className="vpay-wallet-option" onClick={() => setModal("swap")}><span className="vpay-wallet-option-icon"><TrendingUp size={17} /></span><span><strong>Solana swaps</strong><span>Swap SPL tokens on-chain</span></span><ChevronRight size={15} /></button></section>

              <p className="vpay-disclaimer">VPay is a product preview. Sample balances, rates, card details, and transactions are fictional. No money or crypto is held or moved.</p>
            </aside>
          </div>
        </main>
      </div>
      <nav className="vpay-mobile-bottom" aria-label="Quick navigation">{nav.slice(0, 4).map(({ title, icon: Icon, target }, index) => <button key={title} className={`vpay-mobile-nav ${index === 0 ? "is-active" : ""}`} onClick={() => scrollTo(target)}><Icon />{title}</button>)}<button className="vpay-mobile-nav" onClick={() => setModal("profile")}><Settings />Settings</button></nav>

      {notice && <div className="vpay-notice" role="status"><Check className="vpay-notice-icon" size={17} /><span>{notice}</span><button className="vpay-notice-close" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={15} /></button></div>}

      {modal && <div className="vpay-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}><div className="vpay-modal" role="dialog" aria-modal="true" aria-labelledby="vpay-modal-title">
        <div className="vpay-modal-header"><div><h2 id="vpay-modal-title">{modal === "auth" ? "Welcome to VPay" : modal === "send" ? "Send money" : modal === "fund" ? "Add money" : modal === "swap" ? (swapResult ? "Swap complete" : "Swap on Solana") : modal === "convert" ? "Convert Naira ↔ Crypto" : modal === "wallet" ? (walletStep === "backup" ? "Back up your wallet" : walletStep === "import" ? "Import wallet" : walletStep === "info" ? "Your wallet addresses" : "Your crypto wallet") : "Your profile"}</h2><p>{modal === "auth" ? "One account for naira and digital assets." : modal === "send" ? "A simple way to pay people and businesses." : modal === "fund" ? "Fund your naira wallet via Flutterwave BaaS." : modal === "swap" ? (swapResult ? "Your swap was broadcast successfully." : "Live swaps on Solana powered by Jupiter.") : modal === "convert" ? "Convert between naira and crypto with live rates." : modal === "wallet" ? (walletStep === "backup" ? "Save your recovery phrase before continuing." : walletStep === "import" ? "Enter your 12 or 24-word recovery phrase." : walletStep === "info" ? "Your multi-chain addresses across all networks." : "Generate or import a multi-chain wallet.") : "Your personal VPay details."}</p></div><button className="vpay-modal-close" aria-label="Close dialog" onClick={() => { if (modal === "send") resetSendForm(); if (modal === "swap") setSwapResult(null); if (modal === "convert") { setConvertAmount(""); setConvertQuote(null); setConvertError(""); } setModal(null); }}><X size={17} /></button></div>

        {modal === "auth" && <>
          <div className="vpay-auth-brand"><span className="vpay-brand-mark">V</span> VPay</div>
          <div className="vpay-modal-tabs"><button className={`vpay-modal-tab ${authMode === "sign-in" ? "is-active" : ""}`} onClick={() => { setAuthMode("sign-in"); setAuthError(""); }}>Sign in</button><button className={`vpay-modal-tab ${authMode === "sign-up" ? "is-active" : ""}`} onClick={() => { setAuthMode("sign-up"); setAuthError(""); }}>Create account</button></div>
          <form onSubmit={handleAuth}>
            {authMode === "sign-up" && <div className="vpay-field"><label htmlFor="vpay-name">Full name</label><input id="vpay-name" name="display_name" placeholder="Your name" autoComplete="name" required /></div>}
            <div className="vpay-field"><label htmlFor="vpay-email">Email address</label><input id="vpay-email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required /></div>
            <div className="vpay-field"><label htmlFor="vpay-password">Password</label><input id="vpay-password" name="password" type="password" placeholder="At least 8 characters" autoComplete={authMode === "sign-up" ? "new-password" : "current-password"} minLength={8} required /></div>
            {authError && <p className="vpay-auth-error" role="alert">{authError}</p>}
            <button className="vpay-primary-button" type="submit" disabled={busy}>{busy ? "Please wait…" : authMode === "sign-in" ? "Sign in securely" : "Create VPay account"}<ChevronRight size={15} /></button>
          </form>
          <div className="vpay-auth-divider">or continue with</div>
          <button className="vpay-secondary-button" onClick={() => void handleOAuth("google")}><GoogleMark />Continue with Google</button>
          <button className="vpay-secondary-button vpay-lovable-button" onClick={() => void handleOAuth("lovable")}><span className="lovable-heart" aria-hidden="true">♥</span>Continue with Lovable</button>
          {authMode === "sign-up" && <p className="vpay-mode-note">We’ll create a private profile with your name and Nigeria as your starting market. Email confirmation is required.</p>}
        </>}

        {modal === "send" && (transferResult ? <>
          <div className="vpay-transfer-success">
            <div className="vpay-transfer-success-icon"><Check size={28} /></div>
            <strong>Transfer submitted</strong>
            <p>₦{transferResult.amount.toLocaleString()} is on its way.</p>
            <div className="vpay-transfer-ref"><span>Reference</span><strong>{transferResult.reference}</strong></div>
          </div>
          <button className="vpay-primary-button" type="button" onClick={() => { resetSendForm(); }}>Send another transfer <ArrowUpRight size={15} /></button>
          <button className="vpay-switch-auth" type="button" onClick={() => { resetSendForm(); setModal(null); }}>Close</button>
        </> : <form onSubmit={handleSendMoney}>
          <div className="vpay-mode-note">Send naira to any Nigerian bank account instantly via Flutterwave.</div>
          {sendError && <p className="vpay-auth-error" role="alert">{sendError}</p>}
          <div className="vpay-field">
            <label htmlFor="vpay-bank-select">Bank</label>
            <div className="vpay-bank-select">
              <button type="button" className="vpay-bank-select-trigger" onClick={() => setBankDropdownOpen(!bankDropdownOpen)} disabled={banksLoading}>
                {banksLoading ? <><Loader2 size={15} className="vpay-spin" /> Loading banks…</> : selectedBank ? <><span>{selectedBank.name}</span><ChevronDown size={15} /></> : <><span className="vpay-bank-placeholder">Select recipient bank</span><ChevronDown size={15} /></>}
              </button>
              {bankDropdownOpen && <div className="vpay-bank-dropdown">
                <div className="vpay-bank-search"><Search size={14} /><input autoFocus placeholder="Search banks…" value={bankSearch} onChange={(e) => setBankSearch(e.target.value)} /></div>
                <div className="vpay-bank-list">{filteredBanks.length === 0 ? <p className="vpay-bank-empty">No banks found</p> : filteredBanks.slice(0, 50).map((bank) => <button type="button" key={bank.id} className="vpay-bank-option" onClick={() => { setSelectedBank(bank); setBankDropdownOpen(false); setBankSearch(""); }}><span>{bank.name}</span><span className="vpay-bank-code">{bank.code}</span></button>)}</div>
              </div>}
            </div>
          </div>
          <div className="vpay-field">
            <label htmlFor="vpay-account-number">Account number</label>
            <input id="vpay-account-number" inputMode="numeric" maxLength={10} placeholder="10-digit account number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))} required />
            {resolving && <span className="vpay-resolve-status"><Loader2 size={12} className="vpay-spin" /> Resolving account name…</span>}
            {resolvedName && !resolving && <span className="vpay-resolve-status vpay-resolve-ok"><Check size={12} /> {resolvedName}</span>}
          </div>
          <div className="vpay-field">
            <label htmlFor="vpay-send-amount">Amount (NGN)</label>
            <input id="vpay-send-amount" inputMode="decimal" type="number" min="100" step="any" placeholder="0.00" value={sendAmount} onChange={(e) => setSendAmount(e.target.value)} required />
          </div>
          <button className="vpay-primary-button" type="submit" disabled={sending || !selectedBank || accountNumber.length !== 10 || !sendAmount}>
            {sending ? <><Loader2 size={15} className="vpay-spin" /> Sending…</> : <>Send ₦{sendAmount ? Number(sendAmount).toLocaleString() : "0"} <ArrowUpRight size={15} /></>}
          </button>
        </form>)}

        {modal === "fund" && <>
          {virtualAccount ? <>
            <div className="vpay-transfer-success">
              <div className="vpay-transfer-success-icon"><Landmark size={28} /></div>
              <strong>Your VPay account number</strong>
              <p>Transfer from any Nigerian bank to fund instantly.</p>
              <div className="vpay-virtual-account">
                <div className="vpay-virtual-account-row"><span>Account number</span><strong>{virtualAccount.account_number}</strong></div>
                <div className="vpay-virtual-account-row"><span>Bank</span><strong>{virtualAccount.bank_name}</strong></div>
                <div className="vpay-virtual-account-row"><span>Account name</span><strong>VPay · {profile?.display_name ?? "User"}</strong></div>
              </div>
              <button className="vpay-secondary-button" type="button" onClick={() => void copyToClipboard(virtualAccount.account_number)}>
                <Copy size={15} /> Copy account number
              </button>
            </div>
            <div className="vpay-fund-note" style={{ marginTop: 16 }}>
              <ShieldCheck size={14} />
              <span>Funds transferred to this account are processed securely through Flutterwave's regulated BaaS infrastructure.</span>
            </div>
          </> : <>
            <div className="vpay-mode-note">Fund your VPay naira wallet via Flutterwave BaaS. Get a dedicated virtual account number to receive transfers from any Nigerian bank.</div>
            <div className="vpay-fund-options">
              <button className="vpay-wallet-option" disabled={creatingAccount} onClick={() => void handleCreateVirtualAccount()}>
                <span className="vpay-wallet-option-icon"><Landmark size={17} /></span>
                <span><strong>{creatingAccount ? "Creating account…" : "Create virtual account"}</strong><span>Get a dedicated VPay account number to fund from any Nigerian bank</span></span>
                <ChevronRight size={15} />
              </button>
              <button className="vpay-wallet-option" onClick={() => { setModal(null); showNotice("Card funding via Flutterwave Checkout will be available here. You'll be able to pay with any Nigerian debit card."); }}>
                <span className="vpay-wallet-option-icon"><CreditCard size={17} /></span>
                <span><strong>Debit card</strong><span>Instant funding via Flutterwave Checkout — Visa, Verve, Mastercard</span></span>
                <ChevronRight size={15} />
              </button>
              <button className="vpay-wallet-option" onClick={() => { setModal(null); showNotice("USSD funding will display a short code you can dial from your phone to fund your VPay wallet."); }}>
                <span className="vpay-wallet-option-icon"><QrCode size={17} /></span>
                <span><strong>USSD</strong><span>Dial a short code from your phone to fund instantly</span></span>
                <ChevronRight size={15} />
              </button>
            </div>
            <div className="vpay-fund-note">
              <ShieldCheck size={14} />
              <span>All funding is processed securely through Flutterwave's regulated payment infrastructure. VPay does not hold your funds directly.</span>
            </div>
          </>}
        </>}

        {modal === "swap" && (swapResult ? <>
          <div className="vpay-transfer-success">
            <div className="vpay-transfer-success-icon"><Check size={28} /></div>
            <strong>Swap broadcast successfully</strong>
            <p>{swapResult.inputAmount} {swapResult.inputSymbol} → {(Number(swapResult.outputAmount) / (swapResult.outputSymbol === "SOL" || swapResult.outputSymbol === "BONK" ? 1e9 : 1e6)).toFixed(6)} {swapResult.outputSymbol}</p>
            <div className="vpay-transfer-ref"><span>Signature</span><strong>{maskAddress(swapResult.signature, 8, 6)}</strong></div>
            <a href={getExplorerUrl(swapResult.signature)} target="_blank" rel="noopener noreferrer" className="vpay-primary-button" style={{ textDecoration: "none", display: "inline-flex", marginTop: 12 }}>
              View on Solscan <ExternalLink size={15} />
            </a>
          </div>
          <button className="vpay-switch-auth" type="button" onClick={() => { setSwapResult(null); setSwapQuote(null); }}>Make another swap</button>
          <button className="vpay-switch-auth" type="button" onClick={() => { setSwapResult(null); setModal(null); }}>Close</button>
        </> : <form onSubmit={handleSwapSubmit}>
          <div className="vpay-swap-card">
            <div className="vpay-field" style={{ marginTop: 0 }}>
              <label>From</label>
              <div className="vpay-swap-input-row">
                <input type="number" min="0" step="any" placeholder="0.0" value={swapAmount} onChange={(e) => setSwapAmount(e.target.value)} required />
                <select className="vpay-token-select" value={swapFrom} onChange={(e) => { setSwapFrom(e.target.value as TokenSymbol); setSwapQuote(null); }}>
                  {TOKEN_LIST.map((t) => <option key={t.symbol} value={t.symbol}>{t.symbol}</option>)}
                </select>
              </div>
            </div>
            <button type="button" className="vpay-swap-flip" aria-label="Switch tokens" onClick={swapTokens}><ArrowLeftRight size={16} /></button>
            <div className="vpay-field" style={{ marginTop: 0 }}>
              <label>To</label>
              <div className="vpay-swap-input-row">
                <input type="text" readOnly placeholder="0.0" value={swapQuote ? (Number(swapQuote.outAmount) / (swapFrom === "SOL" || swapFrom === "BONK" ? 1e9 : 1e6)).toFixed(6) : ""} />
                <select className="vpay-token-select" value={swapTo} onChange={(e) => { setSwapTo(e.target.value as TokenSymbol); setSwapQuote(null); }}>
                  {TOKEN_LIST.map((t) => <option key={t.symbol} value={t.symbol}>{t.symbol}</option>)}
                </select>
              </div>
            </div>
          </div>
          {quoteLoading && <div className="vpay-swap-quote-loading"><Loader2 size={13} className="vpay-spin" /> Fetching live quote from Jupiter…</div>}
          {swapError && <p className="vpay-auth-error" role="alert">{swapError}</p>}
          {swapQuote && !quoteLoading && <div className="vpay-swap-estimate">
            <div><span>Output</span><strong>{(Number(swapQuote.outAmount) / (swapTo === "SOL" || swapTo === "BONK" ? 1e9 : 1e6)).toFixed(6)} {swapTo}</strong></div>
            <div><span>Price impact</span><strong className={Number(swapQuote.priceImpactPct) > 1 ? "vpay-impact-warn" : ""}>{Number(swapQuote.priceImpactPct).toFixed(2)}%</strong></div>
          </div>}
          {!wallet?.solana && <div className="vpay-mode-note" style={{ marginTop: 12 }}>Connect your Solana wallet to execute this swap on-chain.</div>}
          <p className="vpay-modal-footnote">Swaps are signed locally with your wallet key and broadcast to Solana. Network fees apply.</p>
          <button className="vpay-primary-button" type="submit" disabled={!swapQuote || quoteLoading || swapExecuting}>
            {swapExecuting ? <><Loader2 size={15} className="vpay-spin" /> Signing & broadcasting…</> : quoteLoading ? <><Loader2 size={15} className="vpay-spin" /> Getting quote…</> : <>Swap {swapFrom} → {swapTo} <ArrowLeftRight size={15} /></>}
          </button>
        </form>)}

        {modal === "convert" && <form onSubmit={handleConvertSubmit}>
          <div className="vpay-modal-tabs" style={{ marginBottom: 16 }}>
            <button type="button" className={`vpay-modal-tab ${convertDirection === "crypto-to-naira" ? "is-active" : ""}`} onClick={() => { setConvertDirection("crypto-to-naira"); setConvertQuote(null); }}>Crypto → Naira</button>
            <button type="button" className={`vpay-modal-tab ${convertDirection === "naira-to-crypto" ? "is-active" : ""}`} onClick={() => { setConvertDirection("naira-to-crypto"); setConvertQuote(null); }}>Naira → Crypto</button>
          </div>
          <div className="vpay-swap-card">
            <div className="vpay-field" style={{ marginTop: 0 }}>
              <label>{convertDirection === "crypto-to-naira" ? "You sell" : "You pay"}</label>
              <div className="vpay-swap-input-row">
                <input type="number" min="0" step="any" placeholder="0.0" value={convertAmount} onChange={(e) => setConvertAmount(e.target.value)} required />
                {convertDirection === "crypto-to-naira" ? (
                  <select className="vpay-token-select" value={convertToken} onChange={(e) => { setConvertToken(e.target.value as TokenSymbol); setConvertQuote(null); }}>
                    {TOKEN_LIST.map((t) => <option key={t.symbol} value={t.symbol}>{t.symbol}</option>)}
                  </select>
                ) : (
                  <span className="vpay-token-select" style={{ cursor: "default", display: "flex", alignItems: "center", justifyContent: "center" }}>NGN</span>
                )}
              </div>
            </div>
            <div className="vpay-convert-arrow"><ArrowLeftRight size={16} /></div>
            <div className="vpay-field" style={{ marginTop: 0 }}>
              <label>{convertDirection === "crypto-to-naira" ? "You receive" : "You receive"}</label>
              <div className="vpay-swap-input-row">
                <input type="text" readOnly placeholder="0.0" value={convertQuote ? (convertDirection === "crypto-to-naira" ? formatNgn(convertQuote.ngnAmount) : formatCrypto(convertQuote.tokenAmount, convertToken)) : ""} />
                {convertDirection === "crypto-to-naira" ? (
                  <span className="vpay-token-select" style={{ cursor: "default", display: "flex", alignItems: "center", justifyContent: "center" }}>NGN</span>
                ) : (
                  <select className="vpay-token-select" value={convertToken} onChange={(e) => { setConvertToken(e.target.value as TokenSymbol); setConvertQuote(null); }}>
                    {TOKEN_LIST.map((t) => <option key={t.symbol} value={t.symbol}>{t.symbol}</option>)}
                  </select>
                )}
              </div>
            </div>
          </div>
          {convertLoading && <div className="vpay-swap-quote-loading"><Loader2 size={13} className="vpay-spin" /> Fetching live conversion rate…</div>}
          {convertError && <p className="vpay-auth-error" role="alert">{convertError}</p>}
          {convertQuote && !convertLoading && <div className="vpay-swap-estimate">
            <div><span>Rate</span><strong>₦{convertQuote.ngnUsdRate.toLocaleString()}/USD</strong></div>
            <div><span>{convertToken} price</span><strong>${convertQuote.tokenUsdPrice.toFixed(4)}</strong></div>
            <div><span>USD value</span><strong>${convertQuote.usdAmount.toFixed(2)}</strong></div>
          </div>}
          {convertDirection === "crypto-to-naira" && !wallet?.solana && <div className="vpay-mode-note" style={{ marginTop: 12 }}>Connect your wallet to sell crypto for naira.</div>}
          <p className="vpay-modal-footnote">{convertDirection === "crypto-to-naira" ? "Crypto is swapped to USDC on Jupiter, then naira is sent to your bank via Flutterwave." : "Pay naira via Flutterwave, then crypto is sent to your wallet address."}</p>
          <button className="vpay-primary-button" type="submit" disabled={!convertQuote || convertLoading}>
            {convertLoading ? <><Loader2 size={15} className="vpay-spin" /> Getting rate…</> : convertDirection === "crypto-to-naira" ? <>Sell {convertToken} for Naira <ArrowUpRight size={15} /></> : <>Buy {convertToken} with Naira <ArrowDownLeft size={15} /></>}
          </button>
        </form>}

        {modal === "wallet" && <>
          {/* Menu step — choose create or import */}
          {walletStep === "menu" && !addresses && <>
            <button className="vpay-wallet-option" disabled={generating} onClick={() => void handleCreateWallet()}>
              <span className="vpay-wallet-option-icon"><Plus size={18} /></span>
              <span><strong>{generating ? "Generating wallet…" : "Create a new wallet"}</strong><span>Generate a 12-word recovery phrase for Solana, EVM & Bitcoin</span></span>
              <ChevronRight size={15} />
            </button>
            <button className="vpay-wallet-option" onClick={() => setWalletStep("import")}>
              <span className="vpay-wallet-option-icon"><Wallet size={17} /></span>
              <span><strong>Import an existing wallet</strong><span>Enter your 12 or 24-word recovery phrase</span></span>
              <ChevronRight size={15} />
            </button>
            <div className="vpay-wallet-warning"><LockKeyhole size={15} /><span>Your recovery phrase is stored only in your browser session and never sent to VPay servers. Only public addresses are saved to your profile.</span></div>
          </>}

          {/* Backup step — show mnemonic after creation */}
          {walletStep === "backup" && wallet && <>
            <div className="vpay-mnemonic-warning"><AlertTriangle size={16} /><span>Write down these 12 words and store them somewhere safe. You will need them to recover your wallet. Anyone with these words controls your funds.</span></div>
            <div className="vpay-mnemonic-grid">
              {wallet.mnemonic.split(" ").map((word, i) => (
                <div className="vpay-mnemonic-word" key={i}><span className="vpay-mnemonic-num">{i + 1}</span><span>{word}</span></div>
              ))}
            </div>
            <div className="vpay-mnemonic-actions">
              <button className="vpay-secondary-button" type="button" onClick={() => void copyToClipboard(wallet.mnemonic)}>
                <Copy size={15} /> {copied ? "Copied!" : "Copy phrase"}
              </button>
            </div>
            <button className="vpay-primary-button" type="button" onClick={() => { setWalletStep("info"); }}>
              I've saved my phrase <ChevronRight size={15} />
            </button>
          </>}

          {/* Import step — enter mnemonic */}
          {walletStep === "import" && <>
            <form onSubmit={handleImportWallet}>
              <div className="vpay-field">
                <label htmlFor="vpay-mnemonic-input">Recovery phrase (12 or 24 words)</label>
                <textarea id="vpay-mnemonic-input" className="vpay-textarea" value={mnemonicInput} onChange={(e) => setMnemonicInput(e.target.value)} placeholder="word word word word word word word word word word word word" rows={3} required autoFocus />
              </div>
              {walletError && <p className="vpay-auth-error" role="alert">{walletError}</p>}
              <button className="vpay-primary-button" type="submit" disabled={generating}>
                {generating ? "Importing…" : "Import wallet"} <ChevronRight size={15} />
              </button>
            </form>
            <button className="vpay-switch-auth" type="button" onClick={() => setWalletStep("menu")}>Back to options</button>
          </>}

          {/* Info step — show wallet addresses */}
          {walletStep === "info" && addresses && <>
            <div className="vpay-wallet-addresses">
              {chainList.filter((c) => c.address).map((chain) => (
                <div className="vpay-wallet-address-row" key={chain.name}>
                  <span className="vpay-wallet-chain-icon">{chain.icon}</span>
                  <div className="vpay-wallet-chain-info"><strong>{chain.name}</strong><span>{maskAddress(chain.address, 8, 6)}</span></div>
                  <button className="vpay-plain-icon" type="button" aria-label={`Copy ${chain.name} address`} onClick={() => void copyToClipboard(chain.address)}>
                    <Copy size={14} />
                  </button>
                </div>
              ))}
            </div>
            <div className="vpay-mnemonic-actions">
              <button className="vpay-secondary-button" type="button" onClick={() => setShowMnemonic(!showMnemonic)}>
                {showMnemonic ? <EyeOff size={15} /> : <Eye size={15} />} {showMnemonic ? "Hide" : "Reveal"} recovery phrase
              </button>
            </div>
            {showMnemonic && wallet && (
              <div className="vpay-mnemonic-reveal">
                {wallet.mnemonic}
              </div>
            )}
            <button className="vpay-switch-auth" type="button" onClick={() => { clearWallet(); setWalletStep("menu"); setShowMnemonic(false); showNotice("Wallet disconnected. Your addresses are no longer active in this session."); }}>Disconnect wallet</button>
          </>}

          {/* Generating state */}
          {generating && walletStep === "menu" && <div className="vpay-wallet-generating"><div className="vpay-spinner" /><p>Generating your multi-chain wallet…</p></div>}
        </>}

        {modal === "profile" && (user ? <form onSubmit={saveProfile}><div className="vpay-profile-status"><ShieldCheck size={13} /> Identity status: {profile?.verification_status ?? "pending"}</div><div className="vpay-field"><label htmlFor="vpay-profile-name">Display name</label><input id="vpay-profile-name" name="display_name" defaultValue={profile?.display_name ?? ""} placeholder="Your name" required /></div><div className="vpay-field"><label htmlFor="vpay-avatar-url">Avatar image URL</label><input id="vpay-avatar-url" name="avatar_url" type="url" defaultValue={profile?.avatar_url ?? ""} placeholder="https://…" /></div><p className="vpay-modal-footnote">Account: {user.email ?? "Signed in"} · Market: {profile?.country_code ?? "NG"}</p><button className="vpay-primary-button" type="submit">Save profile <Check size={15} /></button><button className="vpay-switch-auth" type="button" onClick={() => { void supabase.auth.signOut(); setModal(null); }}>Sign out</button></form> : <><div className="vpay-mode-note">Sign in to save your profile details, including your name, avatar preference, and verification status.</div><button className="vpay-primary-button" onClick={openAuth}>Sign in or create account <ChevronRight size={15} /></button></>)}
      </div></div>}
    </div>
  );
}

function GoogleMark() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>;
}