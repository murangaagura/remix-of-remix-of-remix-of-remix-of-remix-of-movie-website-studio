import { useEffect, useState } from "react";
import { toast } from "sonner";
import { authMessage, signInWithGoogle, signInWithIdentifier, signUpWithIdentifier } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import { accountPhone } from "@/lib/phone-country";
import type { CountryCode } from "libphonenumber-js";
import { CountryPhoneInput } from "./CountryPhoneInput";
import { startGoogleOneTap } from "@/lib/google-one-tap";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function AuthModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState<CountryCode>("UG");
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

  const field =
    "h-11 w-full rounded-md bg-plan-field px-4 text-sm text-plan-foreground outline-hidden ring-1 ring-plan-border transition placeholder:text-plan-foreground/45 focus:ring-2 focus:ring-vip";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[400px] overflow-hidden rounded-[7px] border-0 bg-plan-surface bg-plan-gradient p-6 text-plan-foreground shadow-2xl sm:rounded-[7px]">
        <DialogHeader>
          <DialogTitle className="text-left text-[20px] font-medium leading-6">
            {mode === "signin" ? "Login" : "Register"}
          </DialogTitle>
          <p className="text-left text-[12px] leading-[18px] text-plan-foreground/70">Keep your watch history on every device</p>
        </DialogHeader>

        <button
          type="button"
          onClick={google}
          disabled={busy}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-[4px] bg-foreground/[0.08] text-sm font-medium ring-1 ring-plan-border transition hover:bg-foreground/[0.14] disabled:opacity-50"
        >
          <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1A6.2 6.2 0 1 1 12 5.8c1.8 0 3 .8 3.7 1.4l2.5-2.4A9.8 9.8 0 1 0 12 21.8c5.6 0 9.4-3.9 9.4-9.5 0-.6-.06-1.1-.16-1.6H12Z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-[11px] uppercase opacity-60">
          <span className="h-px flex-1 bg-plan-border" /> or <span className="h-px flex-1 bg-plan-border" />
        </div>

        <form onSubmit={submit} className="space-y-2">
          {mode === "signup" && (
            <input
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={field}
            />
          )}
          <input
            required
            placeholder="Phone number or email"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className={field}
          />
          {mode === "signup" && (
            <CountryPhoneInput country={country} onCountryChange={setCountry} phone={phone} onPhoneChange={setPhone} disabled={busy} />
          )}
          <input
            type="password"
            required
            minLength={6}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={field}
          />
          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-[4px] bg-plan-cta text-sm font-medium text-vip-foreground transition hover:brightness-105 disabled:opacity-50"
          >
            {mode === "signin" ? "Sign in" : "Sign up"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          className="text-center text-xs opacity-65 transition hover:opacity-100"
        >
          {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </DialogContent>
    </Dialog>
  );
}
