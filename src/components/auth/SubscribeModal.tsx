import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";

const WhopEmbed = lazy(() => import("@/components/auth/WhopEmbed"));
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, Crown, Gem, Loader2, QrCode, UserRound, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_PLANS, getPlans, type PlansSetting } from "@/lib/admin";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import {
  createPaymentIntent,
  expireTx,
  startMobileMoney,
  syncTransaction,
  type PayPlan,
  startCardCheckout,
  startCardSession,
  rememberCardTx,
  syncCardPayment,
  syncPayPalPayment,
} from "@/lib/payments";
import {
  convertPrice,
  resolveCountry,
  flagUrl,
  formatAmount,
  isValidFor,
  phoneFormat,
  priceNotice,
} from "@/lib/countries";
import type { Row } from "@/lib/fdb";
import { PaymentFailedModal } from "@/components/auth/PaymentFailedModal";
import { useMomoNetwork } from "@/hooks/usePawaPredict";
import { MomoPayButton, momoFailState } from "@/components/auth/MomoPayButton";
import { detectVisitorGeo } from "@/lib/geo.functions";
import { PayPalButtons } from "@/components/auth/PayPalButtons";
import { ApplePayLogo, CardLogo, GooglePayLogo, MobileMoneyLogo, PayPalLogo } from "@/components/auth/PaymentLogos";

const TAGS: Record<string, string> = { daily: "Try it", "s-monthly": "Popular" };


type Phase = "idle" | "phone" | "card" | "waiting" | "done" | "failed";

type ModalMethod = "mobile_money" | "card" | "google_pay" | "apple_pay" | "paypal";

const METHODS: Array<{ id: ModalMethod; label: string }> = [
  { id: "mobile_money", label: "Mobile Money" },
  { id: "card", label: "Card" },
  { id: "google_pay", label: "Google Pay" },
  { id: "apple_pay", label: "Apple Pay" },
  { id: "paypal", label: "PayPal" },
];


/** A one-off plan (e.g. a developer API plan) priced in USD instead of the VIP/SVIP list. */
export type CustomPayPlan = { id: string; name: string; usd: number; days: number; tier: string; blurb?: string };

export function SubscribeModal({
  open,
  onOpenChange,
  customPlan,
  onPaid,
  plansOverride,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  customPlan?: CustomPayPlan;
  onPaid?: () => void;
  plansOverride?: PlansSetting;
}) {
  const { user, profile } = useAuth();
  const { refreshSubscription } = useSubscription();
  const [tier, setTier] = useState<"vip" | "svip">("vip");
  const [selected, setSelected] = useState("monthly");
  const [phase, setPhase] = useState<Phase>("idle");
  const [paypalTx, setPaypalTx] = useState<Row | null>(null);
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState("");
  const [qr, setQr] = useState("");
  const [method, setMethod] = useState<ModalMethod>("mobile_money");
  /** Card, Apple Pay and Google Pay all pay inside Whop's on-page checkout. */
  const isWhop = method === "card" || method === "apple_pay" || method === "google_pay";
  const [whopUrl, setWhopUrl] = useState("");
  const [cardSession, setCardSession] = useState("");
  const geoQ = useQuery({
    queryKey: ["visitor-geo"],
    queryFn: () => detectVisitorGeo(),
    staleTime: 3_600_000,
  });
  const geo = geoQ.data?.geo ?? null;
  const ipCode = geo?.code ?? "UG";
  const country = resolveCountry(ipCode, geo, geoQ.data?.rates ?? null);
  // The configured Relworx service is Uganda-only; cards remain available everywhere.
  const momo = country.code === 'UG';
  const methods = METHODS.filter((m) => momo || m.id !== "mobile_money");
  const settings = useQuery({ queryKey: ["plans"], queryFn: getPlans });
  const source = plansOverride ?? settings.data ?? DEFAULT_PLANS;

  const planList = useRef<HTMLDivElement>(null);
  const liveTx = useRef<Row | null>(null);
  const linkTx = useRef<Row | null>(null);
  /** Payments whose failure was already shown — never pop the failed window again for them. */
  const reportedFail = useRef<Set<string>>(new Set());

  const TIERS = {
    vip: { label: "VIP Member", blurb: "Phones, tablets and computers", icon: Gem, plans: source.vip },
    svip: {
      label: "SVIP Member",
      blurb: "Everything in VIP + TV viewing + SVIP theater",
      icon: Crown,
      plans: source.svip,
    },
  };

  const active = TIERS[tier];
  const raw = active.plans.find((p) => p.id === selected) ?? active.plans[0] ?? DEFAULT_PLANS[tier][0];
  const ugxPerUsd = geoQ.data?.rates?.["UGX"] ?? 3700;
  const plan: PayPlan = customPlan
    ? { id: customPlan.id, name: customPlan.name, price: Math.round(customPlan.usd * ugxPerUsd), days: customPlan.days, tier: customPlan.tier, devices: 1 }
    : {
    id: raw?.id ?? 'monthly',
    name: raw?.name ?? 'Monthly',
    price: raw?.price ?? 15000,
    days: raw?.hours ? raw.hours / 24 : raw?.days ?? 30,
    tier,
    devices: Number(raw?.devices ?? 1) || 1,
  };
  /** Same plan, priced in the buyer's own currency. */
  const localPrice = convertPrice(plan.price, country);
  const notice = priceNotice(localPrice, country);
  const [failOpen, setFailOpen] = useState(false);
  /** Provider guessed from the entered number, e.g. MTN MoMo. */
  const network = useMomoNetwork(phone, country, method === "mobile_money");
  const detected = network.name;

  useEffect(() => {
    if (!momo && method === "mobile_money") setMethod("card");
  }, [momo, method]);

  useEffect(() => {
    if (!profile?.phone || phone) return;
    setPhone(String(profile.phone).replace(/[^0-9]/g, "").replace(new RegExp(`^${country.dial}`), "").replace(/^0+/, ""));
  }, [profile, phone]);

  /** Mints a scannable pay-on-another-device link for the selected plan. */
  const mintLink = useCallback(async () => {
    if (!user || !open) return;
    try {
      if (linkTx.current) await expireTx(String(linkTx.current.id)).catch(() => {});
      const tx = await createPaymentIntent({
        userId: user.id,
        plan,
        method: "link",
        currency: country.currency,
        amount: localPrice,
      });
      linkTx.current = tx;
      const url = `${window.location.origin}/pay/${tx.id}`;
      const QRCode = (await import("qrcode")).default;
      setQr(await QRCode.toDataURL(url, { margin: 1, width: 240 }));
    } catch {
      setQr("");
    }
    // plan identity is what matters, not the object reference
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, open, plan.id, plan.price, country.currency, localPrice]);


  useEffect(() => {
    if (open && phase === "idle" && method !== 'card') void mintLink();
  }, [open, phase, method, mintLink]);

  useEffect(() => {
    if (phase === "idle") setCardSession("");
  }, [phase]);

  useEffect(() => {
    if (!open) {
      setPhase("idle");
      setStatus("");
      setWhopUrl("");
      setCardSession("");
      setPaypalTx(null);
      liveTx.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !user || method !== "paypal" || phase !== "idle" || paypalTx) return;
    let cancelled = false;
    setStatus("Loading the secure PayPal button…");
    void createPaymentIntent({
      userId: user.id,
      plan,
      method: "paypal",
      currency: country.currency,
      amount: localPrice,
    })
      .then((tx) => {
        if (cancelled) return;
        setPaypalTx(tx);
        setPhase("card");
        setStatus("Pay securely with the PayPal button below.");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPhase("failed");
        setStatus(err instanceof Error ? err.message : "Could not start PayPal.");
      });
    return () => {
      cancelled = true;
    };
    // Create one pending transaction for the selected PayPal plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id, method, phase, paypalTx, plan.id, country.currency, localPrice]);

  /** Card: load Whop's embedded checkout as soon as Card is selected. */
  useEffect(() => {
    if (!open || !user || !isWhop || phase !== "idle") return;
    void payCard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id, method, phase, plan.id, country.currency, localPrice]);

  /** One-second poll so paying on a second device also completes here. */
  useEffect(() => {
    // Stop checking once a result is shown, so a closed "failed" popup never reopens.
    if (!open || phase === "failed" || phase === "done") return;
    const id = window.setInterval(() => {
      void (async () => {
        const tx = liveTx.current ?? linkTx.current;
        if (!tx) return;
        const txId = String(tx.id);
        if (reportedFail.current.has(txId)) return;
        const result =
          method === "mobile_money"
            ? await syncTransaction(txId).catch(() => null)
            : method === "paypal" && liveTx.current
              ? await syncPayPalPayment(txId).catch(() => null)
              : await syncCardPayment(txId).catch(() => null);
        if (!result) return;
        if (result.status === "completed") {
          setPhase("done");
          setStatus(customPlan ? "Payment confirmed — your plan is active." : "Payment confirmed — enjoy your membership.");
          refreshSubscription();
          onPaid?.();
          toast.success(customPlan ? `${customPlan.name} activated` : "Membership activated");
          window.setTimeout(() => onOpenChange(false), 1600);
        } else if (result.status === "failed") {
          if (reportedFail.current.has(txId)) return;
          reportedFail.current.add(txId);
          if (liveTx.current && String(liveTx.current.id) === txId) liveTx.current = null;
          setPhase("failed");
          setStatus(result.message);
          setFailOpen(true);
        } else if (phase === "waiting") {
          setStatus(result.message);
        }
      })();
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, phase, method, onOpenChange, refreshSubscription]);

  const pay = async () => {
    if (!user) return;
    if (!isValidFor(phone, country)) {
      toast.error(`Enter a valid ${country.name} mobile money number`);
      return;
    }
    if (notice) {
      toast.error(
        notice === "low"
          ? `This plan is below the ${country.currency} minimum of ${country.min.toLocaleString()}`
          : `This plan is above the ${country.currency} maximum of ${country.max.toLocaleString()}`,
      );
      return;
    }
    setPhase("waiting");
    setStatus("Sending the payment request to your phone…");
    try {
      const tx = await createPaymentIntent({
        userId: user.id,
        plan,
        method: "mobile_money",
        currency: country.currency,
        amount: localPrice,
      });
      liveTx.current = await startMobileMoney(tx, phone, network.code);
      setStatus("Approve the prompt on your phone to finish.");

    } catch (err) {
      setPhase("failed");
      setStatus(err instanceof Error ? err.message : "Could not start the payment.");
      setFailOpen(true);
    }
  };

  /** Starts a Whop one-click checkout and opens it in a new tab. */
  const payCard = async () => {
    if (!user) return;
    setPhase("waiting");
    setStatus("Preparing the secure payment page…");
    if (method === "paypal") {
      try {
        const tx = await createPaymentIntent({ userId: user.id, plan, method, currency: country.currency, amount: localPrice });
        setPaypalTx(tx);
        setPhase("card");
        setStatus("Tap the PayPal button below to pay — you stay on this page.");
      } catch (err) {
        setPhase("failed");
        setStatus(err instanceof Error ? err.message : "Could not start PayPal.");
        setFailOpen(true);
      }
      return;
    }
    if (isWhop) {
      // Card, Apple Pay and Google Pay use Whop's on-page checkout; payment is confirmed in the background.
      try {
        const tx = await createPaymentIntent({ userId: user.id, plan, method, currency: country.currency, amount: localPrice });
        liveTx.current = tx;
        const session = await startCardSession(tx, user.email ?? undefined);
        setCardSession(session.sessionId);
        setPhase("card");
        setStatus("Pay with Apple Pay, Google Pay or card below.");
      } catch (err) {
        setPhase("failed");
        setStatus(err instanceof Error ? err.message : "Could not start the card payment.");
        setFailOpen(true);
      }
      return;
    }
    // Apple Pay / Google Pay: open the tab right away so pop-up blockers allow it.
    const win = window.open("about:blank", "_blank");
    try {
      const tx = await createPaymentIntent({
        userId: user.id,
        plan,
        method,
        currency: country.currency,
        amount: localPrice,
      });
      liveTx.current = tx;
      const url = await startCardCheckout(tx);
      if (win) win.location.href = url;
      else window.open(url, "_blank");
      setWhopUrl(url);
      setPhase("card");
      setStatus("Finish the payment in the new tab — this page updates automatically once it's confirmed.");
    } catch (err) {
      setPhase("failed");
      win?.close();
      setStatus(err instanceof Error ? err.message : "Could not start the card payment.");
      setFailOpen(true);
    }
  };

  // Phones show the plans in a sideways list: keep the chosen one in view.
  const chosenId = raw?.id;
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const list = planList.current;
      const card = list?.querySelector<HTMLElement>(".cashier-plan-current");
      if (list && card) list.scrollTo({ left: card.offsetLeft - (list.clientWidth - card.offsetWidth) / 2 });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, tier, chosenId]);

  const signIn = () => window.dispatchEvent(new Event("luofilm:open-auth"));
  const scrollPlans = (dir: 1 | -1) => planList.current?.scrollBy({ left: dir * 240, behavior: "smooth" });
  const length = plan.days >= 365 ? "12 months" : plan.days < 1 ? `${raw?.hours ?? 24} hours` : plan.days === 1 ? "24 hours" : `${plan.days} days`;
  const accountName = String(user?.name || profile?.["display_name"] || user?.email?.split("@")[0] || "My account");

  return (
    <Dialog open={open} onOpenChange={onOpenChange} modal={false}>
      {/* Non-modal so PayPal/Whop windows (added outside this dialog) stay clickable and typeable. */}
      {open && createPortal(<div aria-hidden className="cashier-mask fixed inset-0 z-50" />, document.body)}
      <DialogContent
        hideCloseButton
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        onInteractOutside={(e) => e.preventDefault()}
        className="cashier block w-[calc(100vw-1rem)] max-w-[790px] gap-0 overflow-y-auto border-0 p-0 md:grid md:grid-cols-[minmax(0,544px)_minmax(0,1fr)] md:overflow-hidden"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Choose your membership</DialogTitle>
        </DialogHeader>

        <div className="cashier-main">
          <div className="cashier-user">
            <span className="cashier-avatar"><UserRound className="size-6" /></span>
            <div className="min-w-0 flex-1">
              <p className="cashier-name truncate">{user ? accountName : "Login / Register"}</p>
              <p className="cashier-user-sub">
                {user ? (customPlan?.blurb ?? "Choose a plan to unlock every movie, series and episode") : "Log in to buy a plan and watch on all your devices"}
              </p>
            </div>
            {!user && <button type="button" onClick={signIn} className="cashier-login">Login now</button>}
          </div>

          {!customPlan && (
            <div className="cashier-tabs">
              {(Object.keys(TIERS) as Array<"vip" | "svip">).map((k) => {
                const T = TIERS[k];
                const Icon = T.icon;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={tier === k}
                    onClick={() => {
                      setTier(k);
                      setSelected(TIERS[k].plans[0]?.id ?? "monthly");
                      setPhase("idle");
                      setPaypalTx(null);
                    }}
                    className="cashier-tab"
                  >
                    <span className="cashier-tab-title"><Icon className={k === "svip" ? "cashier-gem cashier-gem-svip" : "cashier-gem"} />{T.label}</span>
                    <span className="cashier-tab-desc">{T.blurb}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="cashier-body">
            <div className="relative">
              {!customPlan && active.plans.length > 3 && (
                <>
                  <button type="button" aria-label="Earlier plans" onClick={() => scrollPlans(-1)} className="cashier-arrow left-0"><ChevronLeft className="size-5" /></button>
                  <button type="button" aria-label="More plans" onClick={() => scrollPlans(1)} className="cashier-arrow -right-3.5"><ChevronRight className="size-5" /></button>
                </>
              )}
              <div ref={planList} className="cashier-plans">
                {customPlan ? (
                  <div className="cashier-plan cashier-plan-current">
                    <span className="cashier-plan-name">{customPlan.name}</span>
                    <span className="cashier-plan-price"><small>{country.currency}</small>{formatAmount(localPrice, "").trim()}</span>
                    <span className="cashier-plan-note">US${customPlan.usd.toFixed(2)} · {length}</span>
                  </div>
                ) : active.plans.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={raw?.id === p.id}
                    onClick={() => {
                      setSelected(p.id);
                      setPhase("idle");
                      setPaypalTx(null);
                    }}
                    className={`cashier-plan ${raw?.id === p.id ? "cashier-plan-current" : ""}`}
                  >
                    {TAGS[p.id] && <span className="cashier-badge">{TAGS[p.id]}</span>}
                    <span className="cashier-plan-name">{p.name}</span>
                    <span className="cashier-plan-price"><small>{country.currency}</small>{formatAmount(convertPrice(p.price, country), "").trim()}</span>
                    <span className="cashier-plan-note">{p.hours ? `${p.hours} hours` : p.days === 1 ? "24 hours" : `${p.days} days`}</span>
                    <span className="cashier-plan-note">{Number(p.devices ?? 1)} {Number(p.devices ?? 1) === 1 ? "device" : "devices"}</span>
                  </button>
                ))}
              </div>
            </div>
            {!customPlan && raw?.note && <p className="cashier-desc">{plan.name}: {raw.note}</p>}

            <h3 className="cashier-heading">Payment method <small>{country.name} ({country.currency})</small></h3>
              <div className={`mt-1.5 grid gap-1.5 sm:gap-2 grid-flow-col auto-cols-fr`}>
                {methods.map((m) => {
                  const on = method === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={phase === "waiting" || phase === "done"}
                      onClick={() => {
                        setMethod(m.id);
                        setPhase("idle");
                        setStatus("");
                        setPaypalTx(null);
                      }}
                      className={`flex h-[44px] min-w-0 flex-col sm:h-[52px] items-center justify-center gap-1 rounded-[10px] bg-cashier-card px-1.5 transition ${
                        on
                          ? "bg-cashier-selected"
                          : "hover:bg-cashier-selected/50"
                      }`}
                    >
                      {m.id === "mobile_money" ? (
                          <MobileMoneyLogo providers={country.providers} />
                      ) : m.id === "card" ? (
                        <CardLogo />
                      ) : m.id === "google_pay" ? (
                        <GooglePayLogo />
                      ) : m.id === "paypal" ? (
                        <PayPalLogo />
                      ) : (
                        <ApplePayLogo />
                      )}
                      <span className="block max-w-full truncate text-[8.5px] font-semibold leading-[1.3] opacity-80 sm:text-[10px]">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            {!customPlan && (
              <div className="hidden md:block">
                <h3 className="cashier-heading">{tier === "svip" ? "SVIP" : "VIP"} member benefits</h3>
                <MemberBenefits tier={tier} />
              </div>
            )}
          </div>
        </div>

        <aside className="cashier-pay">
          <p className="cashier-total"><span>Pay</span><small>{country.currency}</small>{formatAmount(localPrice, "").trim()}</p>
          <p className="cashier-pill">{plan.name}</p>
              {notice && (
                <p className="mt-2 text-[10.5px] font-semibold leading-snug text-plan-accent">
                  {notice === "low"
                    ? `This amount is below the ${country.currency} minimum (${country.min.toLocaleString()}). Pick a longer plan.`
                    : `This amount is above the ${country.currency} maximum (${country.max.toLocaleString()}). Pick a shorter plan.`}
                </p>
              )}

          <div className="cashier-qr">
            {user && qr ? (
              <img src={qr} alt="Scan to pay on your phone" />
            ) : (
              <div className="cashier-qr-mask">
                {user ? <Loader2 className="size-6 animate-spin" /> : (
                  <>
                    <Link to="/terms" target="_blank">Membership terms</Link>
                    <Link to="/privacy" target="_blank">Privacy policy</Link>
                    <button type="button" onClick={signIn}>Agree and pay</button>
                  </>
                )}
              </div>
            )}
          </div>
          <p className="cashier-channel">
            <QrCode className="size-3.5" /> Scan to pay on your phone
          </p>

          {user && (
            <div className="cashier-form">
              {phase === "card" && whopUrl && !isWhop && (
                <div className="mt-3 rounded-lg bg-foreground/[0.06] p-4 text-center ring-1 ring-foreground/10">
                  <Loader2 className="mx-auto size-5 animate-spin opacity-60" />
                  <p className="mt-2 text-[12px] font-semibold">Waiting for your payment…</p>
                  <a
                    href={whopUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block rounded-full bg-plan-cta px-4 py-2 text-[11px] font-semibold"
                  >
                    Reopen the payment page
                  </a>
                </div>
              )}

              {method === "mobile_money" && phase !== "done" && (
                <div className="mt-3">
                  <label className="text-[11px] font-semibold opacity-70">
                    <img
                      src={flagUrl(country)}
                      alt=""
                      className="mr-1 inline-block h-[12px] w-[18px] rounded-[2px] object-cover align-[-1px] ring-1 ring-foreground/10"
                    />
                    {country.name} mobile money number
                  </label>
                  <div className="mt-1 flex h-10 w-full items-center gap-2 rounded-md bg-plan-field pl-3 pr-4 ring-1 ring-plan-border focus-within:ring-2 focus-within:ring-cashier-gold">
                    <img
                      src={flagUrl(country)}
                      alt={country.name}
                      className="h-[14px] w-[21px] shrink-0 rounded-[2px] object-cover ring-1 ring-foreground/10"
                    />
                    <span className="shrink-0 text-sm font-semibold">+{country.dial}</span>
                    <input
                      value={(() => {
                        let d = phone.replace(/[^0-9]/g, "");
                        if (d.startsWith(country.dial) && d.length > country.localLength) d = d.slice(country.dial.length);
                        return d.replace(/^0+/, "");
                      })()}
                      onChange={(e) => {
                        let d = e.target.value.replace(/[^0-9]/g, "");
                        d = d.replace(/^0+/, "");
                        setPhone(d.slice(0, country.localLength));
                      }}
                      inputMode="tel"
                      disabled={phase === "waiting"}
                      placeholder={phoneFormat(country).replace(`+${country.dial} `, "")}
                      className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
                    />
                  </div>
                  <p className="mt-1 text-[10.5px] opacity-60">
                    Format: {phoneFormat(country)} ({country.localLength} digits after +{country.dial})
                  </p>
                </div>
              )}

              {(phase === "waiting" || phase === "done" || phase === "failed") && (
                <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed" role="status">
                  {phase === "waiting" && <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />}
                  {status}
                </p>
              )}
              <div className="mt-3">
              {method === "paypal" && paypalTx && phase !== "done" && (
                <PayPalButtons
                  tx={paypalTx}
                  onApproved={() => {
                    liveTx.current = paypalTx;
                    setPhase("waiting");
                    setStatus("Confirming your PayPal payment…");
                  }}
                  onError={(m) => {
                    setPhase("failed");
                    setStatus(m);
                  }}
                />
              )}
              {isWhop && cardSession && phase === "card" && (
                <Suspense fallback={<Loader2 className="mx-auto size-5 animate-spin opacity-60" />}>
                  <div>
                    <WhopEmbed
                      sessionId={cardSession}
                      txId={liveTx.current?.id ? String(liveTx.current.id) : undefined}
                      email={user?.email ?? undefined}
                      name={String(user?.name || profile?.["display_name"] || "").trim() || undefined}
                      phone={phone ? `+${country.dial}${phone}` : undefined}
                      country={country.code}
                      onDone={() => {
                        setPhase("waiting");
                        setStatus("Confirming your card payment…");
                      }}
                    />
                  </div>
                </Suspense>
              )}
              {isWhop && phase === "waiting" && !cardSession && (
                <Loader2 className="mx-auto size-5 animate-spin opacity-60" />
              )}
              {method === "mobile_money" ? (
                <MomoPayButton
                  name={detected}
                  logo={network.logo}
                  checking={network.checking && phase !== "waiting"}
                  state={phase === "waiting" ? "waiting" : phase === "done" ? "success" : phase === "failed" ? momoFailState(status) : "idle"}
                  onClick={() => {
                    if (phase === "idle" || phase === "failed" || phase === "phone") void pay();
                  }}
                />
              ) : method !== "paypal" && (!isWhop || phase === "failed") && <button
                type="button"
                disabled={phase === "waiting" || phase === "done"}
                onClick={() => {
                  if (phase === "idle" || phase === "failed") void payCard();
                }}
                className="flex h-11 w-full items-center justify-center rounded-[4px] bg-plan-cta text-[14px] font-medium transition hover:brightness-105 disabled:opacity-60"
              >
                {phase === "waiting"
                  ? "Waiting for payment…"
                  : phase === "done"
                    ? "Activated"
                    : phase === "card"
                        ? "Waiting for card payment…"
                        : phase === "failed"
                          ? "Try again"
                          : `Pay with ${METHODS.find((m) => m.id === method)?.label}`}
              </button>}
              </div>
              <p className="cashier-legal">By continuing you agree to the <Link to="/terms" target="_blank">Membership terms</Link>.</p>
            </div>
          )}
        </aside>

        <button type="button" aria-label="Close" onClick={() => onOpenChange(false)} className="cashier-close"><X className="size-5" /></button>
      </DialogContent>

      <PaymentFailedModal
        open={failOpen}
        onOpenChange={setFailOpen}
        message={status}
        onRetry={() => {
          setFailOpen(false);
          setPhase("idle");
          setStatus("");
        }}
      />
    </Dialog>
  );
}

/** What each membership includes, laid out as Youku's three-column comparison. */
function MemberBenefits({ tier }: { tier: "vip" | "svip" }) {
  const yes = <Check className="mx-auto size-4" aria-label="Included" />;
  const no = <span aria-label="Not included">–</span>;
  const rows: Array<[string, ReactNode, ReactNode, ReactNode]> = [
    ["Premium contents", no, yes, yes],
    ["720P / 1080P / 4K", no, yes, yes],
    ["No ads", no, yes, yes],
    ["Phone, tablet, PC", no, yes, yes],
    ["TV viewing", no, no, yes],
    ["SVIP theater", no, no, yes],
  ];
  return (
    <table className="cashier-benefits" data-tier={tier}>
      <thead>
        <tr><th aria-label="Benefit" /><th scope="col">Free</th><th scope="col">VIP</th><th scope="col">SVIP</th></tr>
      </thead>
      <tbody>
        {rows.map(([label, free, vip, svip]) => (
          <tr key={label}><th scope="row">{label}</th><td>{free}</td><td>{vip}</td><td>{svip}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
