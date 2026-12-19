import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

import { BetaTag, BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — FiqhGPT" },
      {
        name: "description",
        content:
          "Sign in or create a FiqhGPT account to save your fiqh conversations. Email addresses are verified via OTP.",
      },
      { property: "og:title", content: "Sign in — FiqhGPT" },
      { property: "og:description", content: "Save your fiqh conversations in FiqhGPT." },
    ],
  }),
  component: Auth,
});

async function callSignupOtp(payload: {
  action: "send" | "resend" | "verify";
  email: string;
  password?: string;
  otp?: string;
}) {
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    "signup-otp",
    { body: payload },
  );

  if (error) {
    let message = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try {
        const body = (await ctx.json()) as { error?: string };
        if (body?.error) message = body.error;
      } catch {
        // Ignore parse error and fall back to default error message.
      }
    }
    throw new Error(message);
  }

  if (data?.error) {
    throw new Error(data.error);
  }
}

function Auth() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/" });
    });
  }, [navigate]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim().toLowerCase();
    setBusy(true);
    try {
      if (tab === "signup") {
        await callSignupOtp({ action: "send", email: cleanEmail, password });
        setEmail(cleanEmail);
        setOtp("");
        setAwaitingOtp(true);
        setResendCooldown(30);
        toast.success(`Verification code sent to ${cleanEmail}. Check your spam folder too.`);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          if (/email not confirmed/i.test(error.message)) {
            await callSignupOtp({ action: "resend", email: cleanEmail });
            setEmail(cleanEmail);
            setOtp("");
            setAwaitingOtp(true);
            setResendCooldown(30);
            toast.info(
              "Your email is not verified yet. We sent a 6-digit code to your email (check spam too).",
            );
            return;
          }
          throw error;
        }
        navigate({ to: "/" });
      }
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (otp.length !== 6) {
      toast.error("Please enter the 6-digit verification code.");
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    setBusy(true);
    try {
      await callSignupOtp({ action: "verify", email: cleanEmail, otp });
      if (password) {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        toast.success("Email verified! Welcome to FiqhGPT.");
        navigate({ to: "/" });
      } else {
        toast.success("Email verified! Please sign in.");
        setAwaitingOtp(false);
        setTab("signin");
      }
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function resendOtp() {
    if (busy || resendCooldown > 0) return;
    const cleanEmail = email.trim().toLowerCase();
    setBusy(true);
    try {
      await callSignupOtp({ action: "resend", email: cleanEmail });
      setResendCooldown(30);
      toast.success(`New verification code sent to ${cleanEmail}. Check your spam folder too.`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <Link
        to="/"
        aria-label="Go back home"
        className="absolute top-5 left-5 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M19 12H5" />
          <path d="m12 19-7-7 7-7" />
        </svg>
      </Link>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <BrandMark size={44} />
          <div className="mt-3 flex items-center gap-1.5">
            <span className="font-display text-base font-semibold tracking-tight">FiqhGPT</span>
            <BetaTag />
          </div>
          <h1 className="mt-4 text-xl font-semibold">
            {awaitingOtp
              ? "Verify your email"
              : tab === "signin"
                ? "Welcome back"
                : "Create your account"}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {awaitingOtp
              ? `Enter the 6-digit code sent to ${email}`
              : "Saved chats need a verified email address."}
          </p>
        </div>

        {awaitingOtp ? (
          <form onSubmit={verifyOtp} className="mt-7 space-y-4">
            <div className="flex justify-center">
              <InputOTP
                maxLength={6}
                pattern={REGEXP_ONLY_DIGITS}
                inputMode="numeric"
                autoFocus
                value={otp}
                onChange={setOtp}
                disabled={busy}
              >
                <InputOTPGroup>
                  {Array.from({ length: 6 }, (_, index) => (
                    <InputOTPSlot key={index} index={index} className="h-11 w-11 text-base" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>

            <ul className="list-disc space-y-1 rounded-xl border border-border bg-card py-2.5 pl-7 pr-3.5 text-xs text-muted-foreground">
              <li>Enter the 6-digit OTP sent to {email}.</li>
              <li>Check your spam or junk folder for the OTP if it is not in your inbox.</li>
            </ul>

            <Button type="submit" className="w-full" disabled={busy || otp.length !== 6}>
              {busy ? "Verifying…" : "Verify & continue"}
            </Button>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <button
                type="button"
                disabled={busy || resendCooldown > 0}
                onClick={resendOtp}
                className="underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : "Resend code"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setAwaitingOtp(false);
                  setOtp("");
                }}
                className="underline"
              >
                Change email
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="mt-7 flex rounded-full bg-surface p-0.5">
              {(["signin", "signup"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTab(value)}
                  className={
                    "flex-1 rounded-full py-1.5 text-[13px] font-medium transition-colors " +
                    (tab === value
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground")
                  }
                >
                  {value === "signin" ? "Sign in" : "Sign up"}
                </button>
              ))}
            </div>

            <form onSubmit={submit} className="mt-5 space-y-3">
              <Input
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete={tab === "signin" ? "current-password" : "new-password"}
                  placeholder="Password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Please wait…" : tab === "signin" ? "Sign in" : "Create account"}
              </Button>
            </form>
          </>
        )}

        <p className="mt-6 text-center text-xs text-muted-foreground">
          <Link to="/" className="underline">
            Continue without an account
          </Link>{" "}
          — chats stay temporary.
        </p>
      </div>
    </div>
  );
}
