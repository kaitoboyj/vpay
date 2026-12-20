import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Bell, Check, ChevronRight,
  CircleHelp, CreditCard, Eye, EyeOff, Home, Landmark, LockKeyhole, Menu, Plus,
  QrCode, Send, Settings, ShieldCheck, Sparkles, TrendingUp, Wallet, X, Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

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

type Modal = "auth" | "send" | "fund" | "swap" | "wallet" | "profile" | null;
type Profile = { display_name: string; avatar_url: string | null; verification_status: string; country_code: string };
const transactions = [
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
  const [amount, setAmount] = useState("1");
  const [pair, setPair] = useState(false);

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
            <div><p className="vpay-eyebrow">YOUR MONEY, IN MOTION</p><h1>Good morning, {name} <span aria-hidden="true">✳</span></h1><p>One account for everyday naira and your Solana assets.</p></div>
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
                <button className="vpay-quick-action" onClick={() => showNotice("Your personal VPay account details will appear here after bank-transfer rails are connected.")}><span className="vpay-quick-icon"><QrCode size={18} /></span>Receive</button>
              </div></section>

              <section className="vpay-card vpay-transaction-card" id="transactions">
                <div className="vpay-section-head"><div><h2>Recent activity</h2><p>Sample transactions · not linked to a real account</p></div><button className="vpay-text-button" onClick={() => showNotice("These example transactions are illustrative. Real activity appears after launch.")}>See all <ChevronRight size={13} /></button></div>
                {transactions.map(({ title, sub, amount: value, icon: Icon, income }) => <div className="vpay-transaction-row" key={title}><span className={`vpay-transaction-icon ${income ? "income" : ""}`}><Icon size={17} /></span><div className="vpay-transaction-info"><strong>{title}</strong><span>{sub}</span></div><div className="vpay-transaction-amount"><strong>{value}</strong><span>{income ? "Received" : "Completed · sample"}</span></div></div>)}
              </section>

              <section className="vpay-card vpay-asset-card" id="crypto">
                <div className="vpay-section-head"><div><h2>Your digital assets</h2><p>Solana ecosystem · sample portfolio</p></div><button className="vpay-text-button" onClick={() => setModal("wallet")}>Wallet options <ChevronRight size={13} /></button></div>
                <div className="vpay-asset-row"><span className="vpay-coin">◎</span><div className="vpay-asset-name"><strong>Solana</strong><span>SOL · Solana</span></div><div className="vpay-asset-value"><strong>1.24 SOL</strong><span>≈ ₦ 272,600</span></div><span className="vpay-change">+4.8%</span></div>
                <div className="vpay-asset-row"><span className="vpay-coin usdc">$</span><div className="vpay-asset-name"><strong>USD Coin</strong><span>USDC · Solana</span></div><div className="vpay-asset-value"><strong>68.20 USDC</strong><span>≈ ₦ 104,800</span></div><span className="vpay-change">+0.1%</span></div>
              </section>
            </div>

            <aside className="vpay-column">
              <section><div className="vpay-section-head"><div><h2>VPay card</h2><p>Everyday spending, made simple</p></div><span className="vpay-demo-tag">PREVIEW</span></div><div className="vpay-mini-card"><div className="vpay-mini-card-top"><span>VPay everyday</span><Zap size={17} color="var(--vpay-lime)" /></div><div className="vpay-mini-card-chip" /><div className="vpay-mini-card-number">•••• &nbsp;•••• &nbsp;•••• &nbsp; 2048</div><div className="vpay-mini-card-bottom"><span>Card holder<strong>{profile?.display_name || "VPay member"}</strong></span><span>Valid thru<strong>•• / ••</strong></span></div></div></section>

              <section className="vpay-verify-card"><div className="vpay-verify-top"><span className="vpay-verify-icon"><ShieldCheck size={18} /></span><div><strong>{user ? "Identity check" : "Make VPay yours"}</strong><span>{user ? `Status: ${profile?.verification_status ?? "pending"}` : "Create an account to get started"}</span></div></div><p>{user ? "Complete identity checks before real transfer limits and financial services can be activated." : "Save your profile and get ready for secure, personalised money tools."}</p><button className="vpay-verify-button" onClick={() => user ? showNotice("Identity verification will be connected after a compliant KYC provider is selected.") : openAuth()}>{user ? "Verification details" : "Create an account"}<ChevronRight size={14} /></button></section>

              <section className="vpay-card vpay-asset-card"><div className="vpay-section-head"><div><h2>Explore VPay</h2><p>Built around how you move</p></div><Sparkles size={16} color="var(--vpay-green-deep)" /></div><button className="vpay-wallet-option" onClick={() => setModal("send")}><span className="vpay-wallet-option-icon"><Landmark size={17} /></span><span><strong>Bank transfers</strong><span>Send naira, locally</span></span><ChevronRight size={15} /></button><button className="vpay-wallet-option" onClick={() => setModal("swap")}><span className="vpay-wallet-option-icon"><TrendingUp size={17} /></span><span><strong>Solana swaps</strong><span>Explore SOL tokens</span></span><ChevronRight size={15} /></button></section>

              <p className="vpay-disclaimer">VPay is a product preview. Sample balances, rates, card details, and transactions are fictional. No money or crypto is held or moved.</p>
            </aside>
          </div>
        </main>
      </div>
      <nav className="vpay-mobile-bottom" aria-label="Quick navigation">{nav.slice(0, 4).map(({ title, icon: Icon, target }, index) => <button key={title} className={`vpay-mobile-nav ${index === 0 ? "is-active" : ""}`} onClick={() => scrollTo(target)}><Icon />{title}</button>)}<button className="vpay-mobile-nav" onClick={() => setModal("profile")}><Settings />Settings</button></nav>

      {notice && <div className="vpay-notice" role="status"><Check className="vpay-notice-icon" size={17} /><span>{notice}</span><button className="vpay-notice-close" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={15} /></button></div>}

      {modal && <div className="vpay-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}><div className="vpay-modal" role="dialog" aria-modal="true" aria-labelledby="vpay-modal-title">
        <div className="vpay-modal-header"><div><h2 id="vpay-modal-title">{modal === "auth" ? "Welcome to VPay" : modal === "send" ? "Send money" : modal === "fund" ? "Add money" : modal === "swap" ? "Swap on Solana" : modal === "wallet" ? "Your crypto wallet" : "Your profile"}</h2><p>{modal === "auth" ? "One account for naira and digital assets." : modal === "send" ? "A simple way to pay people and businesses." : modal === "fund" ? "Get ready to fund your naira wallet." : modal === "swap" ? "Preview a route between SOL and Solana tokens." : modal === "wallet" ? "Choose how you’d like to use a wallet." : "Your personal VPay details."}</p></div><button className="vpay-modal-close" aria-label="Close dialog" onClick={() => setModal(null)}><X size={17} /></button></div>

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

        {modal === "send" && <form onSubmit={(event) => finishDemo(event, "Preview only — no money was sent. A Nigerian bank-transfer provider and verified account are needed before launch.")}>
          <div className="vpay-mode-note">Choose a Nigerian bank or send to another VPay member. This preview will not submit a transfer.</div>
          <div className="vpay-field"><label htmlFor="vpay-recipient">Recipient name or account number</label><input id="vpay-recipient" placeholder="e.g. 0123456789" required /></div>
          <div className="vpay-field"><label htmlFor="vpay-bank">Bank</label><input id="vpay-bank" placeholder="Select or enter a bank" required /></div>
          <div className="vpay-field"><label htmlFor="vpay-send-amount">Amount (NGN)</label><input id="vpay-send-amount" inputMode="decimal" type="number" min="1" placeholder="0.00" required /></div>
          <button className="vpay-primary-button" type="submit">Review transfer <ArrowUpRight size={15} /></button>
        </form>}

        {modal === "fund" && <><div className="vpay-mode-note">Funding methods such as Nigerian bank transfer, card, and USSD appear here once a regulated payment partner is selected and connected.</div><button className="vpay-wallet-option" onClick={() => { setModal(null); showNotice("Bank funding is not connected yet. No payment has been initiated."); }}><span className="vpay-wallet-option-icon"><Landmark size={17} /></span><span><strong>Bank transfer</strong><span>NGN · available after launch setup</span></span><ChevronRight size={15} /></button><button className="vpay-wallet-option" onClick={() => { setModal(null); showNotice("Card funding is not connected yet. No payment has been initiated."); }}><span className="vpay-wallet-option-icon"><CreditCard size={17} /></span><span><strong>Debit card</strong><span>Secure checkout, once connected</span></span><ChevronRight size={15} /></button></>}

        {modal === "swap" && <form onSubmit={(event) => finishDemo(event, "Preview only — no crypto was exchanged. A wallet and Solana swap provider must be connected first.")}>
          <div className="vpay-field"><label htmlFor="vpay-swap-amount">Amount to swap</label><input id="vpay-swap-amount" type="number" min="0.001" step="any" value={amount} onChange={(event) => setAmount(event.target.value)} required /></div>
          <div className="vpay-pair"><div className="vpay-pair-box"><span>From</span><strong>{pair ? "USDC" : "SOL"}</strong></div><button type="button" className="vpay-plain-icon" aria-label="Switch swap direction" onClick={() => setPair(!pair)}><ArrowLeftRight size={16} /></button><div className="vpay-pair-box"><span>To</span><strong>{pair ? "SOL" : "USDC"}</strong></div></div>
          <div className="vpay-swap-estimate"><span>Indicative preview rate</span><strong>1 SOL ≈ 163.8 USDC</strong></div>
          <p className="vpay-modal-footnote">Sample rate for interface preview only. Live quotes, network fees, and token availability are not connected.</p>
          <button className="vpay-primary-button" type="submit">Review demo swap <ArrowLeftRight size={15} /></button>
        </form>}

        {modal === "wallet" && <><button className="vpay-wallet-option" onClick={() => { setModal(null); showNotice("Wallet creation is not active in this preview. A security-reviewed Solana wallet integration is required first."); }}><span className="vpay-wallet-option-icon"><Plus size={18} /></span><span><strong>Create a new wallet</strong><span>Generate and protect a recovery phrase</span></span><ChevronRight size={15} /></button><button className="vpay-wallet-option" onClick={() => { setModal(null); showNotice("Wallet import is not active in this preview. Never enter a real recovery phrase here."); }}><span className="vpay-wallet-option-icon"><Wallet size={17} /></span><span><strong>Import an existing wallet</strong><span>Connect through a secure wallet flow</span></span><ChevronRight size={15} /></button><div className="vpay-wallet-warning"><LockKeyhole size={15} /><span>Wallet key creation and recovery-phrase entry are disabled in this preview. VPay does not collect or store wallet secrets.</span></div></>}

        {modal === "profile" && (user ? <form onSubmit={saveProfile}><div className="vpay-profile-status"><ShieldCheck size={13} /> Identity status: {profile?.verification_status ?? "pending"}</div><div className="vpay-field"><label htmlFor="vpay-profile-name">Display name</label><input id="vpay-profile-name" name="display_name" defaultValue={profile?.display_name ?? ""} placeholder="Your name" required /></div><div className="vpay-field"><label htmlFor="vpay-avatar-url">Avatar image URL</label><input id="vpay-avatar-url" name="avatar_url" type="url" defaultValue={profile?.avatar_url ?? ""} placeholder="https://…" /></div><p className="vpay-modal-footnote">Account: {user.email ?? "Signed in"} · Market: {profile?.country_code ?? "NG"}</p><button className="vpay-primary-button" type="submit">Save profile <Check size={15} /></button><button className="vpay-switch-auth" type="button" onClick={() => { void supabase.auth.signOut(); setModal(null); }}>Sign out</button></form> : <><div className="vpay-mode-note">Sign in to save your profile details, including your name, avatar preference, and verification status.</div><button className="vpay-primary-button" onClick={openAuth}>Sign in or create account <ChevronRight size={15} /></button></>)}
      </div></div>}
    </div>
  );
}

function GoogleMark() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>;
}