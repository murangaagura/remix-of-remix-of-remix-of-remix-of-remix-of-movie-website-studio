import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, EyeClosed, X } from "lucide-react";
import { toast } from "sonner";
import coverArt from "@/assets/login-cover.webp";
import movieMaxLogo from "@/assets/moviemax-logo.png";
import { authMessage, signInWithGoogle, signInWithIdentifier, signUpWithIdentifier } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import { accountPhone } from "@/lib/phone-country";
import type { CountryCode } from "libphonenumber-js";
import { CountryPhoneInput } from "./CountryPhoneInput";
import { startGoogleOneTap } from "@/lib/google-one-tap";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export function AuthModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState<CountryCode>("UG");
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(true);
  const [busy, setBusy] = useState(false);
  const { refresh, user } = useAuth();

  // Google One Tap: offered right inside the modal, same Firebase session.
  useEffect(() => {
    if (!open || user) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    void startGoogleOneTap({
      context: "use",
      onSuccess: () => {
        toast.success("Signed in with Google");
        refresh();
        onOpenChange(false);
      },
      onError: (err) => toast.error(authMessage(err)),
    }).then((fn) => (cancelled ? fn() : (stop = fn)));
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [open, user, refresh, onOpenChange]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const normalized = accountPhone(phone, country);
        if (!normalized) {
          toast.error("Enter a valid phone number for the selected country.");
          return;
        }
        await signUpWithIdentifier({ identifier, password, name, phone: normalized, country });
        toast.success("Account created. You're signed in.");
      } else {
        await signInWithIdentifier(identifier, password);
        toast.success("Welcome back!");
      }
      refresh();
      onOpenChange(false);
    } catch (err) {
      toast.error(authMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
      toast.success("Signed in with Google");
      refresh();
      onOpenChange(false);
    } catch (err) {
      toast.error(authMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /** Youku's window asks for the agreement before any sign-in. */
  const agreedFirst = () => {
    if (agreed) return true;
    toast.info("Please agree to the terms and privacy policy first.");
    return false;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        overlayClassName="cashier-mask"
        className="login-box grid w-[calc(100vw-1rem)] max-w-[420px] gap-0 overflow-y-auto border-0 p-0 md:max-w-[835px] md:grid-cols-[333px_minmax(0,1fr)] md:overflow-hidden"
      >
        <div className="login-cover" style={{ backgroundImage: `url(${coverArt})` }}>
          <div className="login-cover-brand">
            <img src={movieMaxLogo} alt="" width={88} height={88} />
            <strong>MOVIE MAX</strong>
            <em>All your movies, one place</em>
          </div>
        </div>

        <div className="login-content" data-mode={mode}>
          <DialogTitle className="sr-only">{mode === "signin" ? "Login" : "Register"}</DialogTitle>
          <div className="login-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={mode === "signin"} onClick={() => setMode("signin")} className="login-tab">Login</button>
            <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => setMode("signup")} className="login-tab">Register</button>
          </div>

          <form onSubmit={(e) => { if (agreedFirst()) void submit(e); else e.preventDefault(); }} className="login-form">
            {mode === "signup" && (
              <div className="login-field">
                <input aria-label="Your name" autoComplete="name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            )}
            <div className="login-field">
              <input required aria-label="Phone number or email" autoComplete="username" placeholder="Phone number or email" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
            </div>
            {mode === "signup" && (
              <CountryPhoneInput dark country={country} onCountryChange={setCountry} phone={phone} onPhoneChange={setPhone} disabled={busy} />
            )}
            <div className="login-field">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                aria-label="Password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((v) => !v)} className="login-eye">
                {showPassword ? <Eye className="size-5" /> : <EyeClosed className="size-5" />}
              </button>
            </div>
            <button type="submit" disabled={busy} className="login-submit">{mode === "signin" ? "Login" : "Register"}</button>
          </form>

          <div className="login-other">
            <p>Other ways to log in</p>
            <button type="button" aria-label="Continue with Google" title="Continue with Google" disabled={busy} onClick={() => { if (agreedFirst()) void google(); }} className="login-google">
              <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
                <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6.1z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
              </svg>
            </button>
          </div>

          <div className="login-agree">
            <input id="login-agree" type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <label htmlFor="login-agree">I have read and agree to the</label>
            <Link to="/terms" target="_blank">Terms</Link>
            <span>and</span>
            <Link to="/privacy" target="_blank">Privacy Policy</Link>
          </div>
        </div>

        <button type="button" aria-label="Close" onClick={() => onOpenChange(false)} className="login-close"><X className="size-4" strokeWidth={2.5} /></button>
      </DialogContent>
    </Dialog>
  );
}
