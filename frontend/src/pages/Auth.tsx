import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { errorMessage, forgotPassword, resendCode, resetPassword, signIn, verifyEmail } from "../lib/api";
import { Button, ButtonLink, Field, Sheet } from "../components/ui";
import { InstallNudge } from "../components/InstallHelper";
import { PrivacyContent } from "./Privacy";

export function Welcome() {
  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-dvh max-w-md flex-col px-6">
      <div className="flex flex-1 flex-col justify-center gap-8 py-10">
        <img src="/icon.svg" alt="" width={64} height={64} className="rounded-2xl" />
        <div>
          <h1 className="text-[34px] font-extrabold leading-tight tracking-tight">
            Your salary,
            <br />
            your habits,
            <br />
            <span className="text-brand">sorted.</span>
          </h1>
          <p className="mt-3 text-lg text-muted">
            Cashthenics helps you make your money last the whole month and keep your routines going, without lectures.
          </p>
        </div>
        <ul className="flex flex-col gap-3 text-[15px]">
          {[
            ["💸", "Know exactly how much you can spend today"],
            ["⚡", "Log an expense in under 10 seconds"],
            ["🔥", "Build streaks for sleep, water, and workouts"],
            ["🎁", "Get your own Wrapped every month"],
          ].map(([e, t]) => (
            <li key={t} className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-surface text-xl" aria-hidden>
                {e}
              </span>
              {t}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-3 pb-6">
        <ButtonLink to="/signup" big block>
          Get started — it's free
        </ButtonLink>
        <ButtonLink to="/login" big block variant="secondary">
          I already have an account
        </ButtonLink>
        <p className="text-center text-xs text-faint">
          Your data stays private. <Link to="/privacy" className="underline">How we handle it</Link>
        </p>
        <InstallNudge />
      </div>
    </div>
  );
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-8">
      <button onClick={() => navigate("/")} className="-ml-3 mt-3 grid h-12 w-12 place-items-center rounded-full active:bg-surface-2" aria-label="Back">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight">{title}</h1>
      <p className="mb-6 mt-1 text-muted">{subtitle}</p>
      {children}
    </div>
  );
}

function strength(pw: string): { label: string; tone: string; score: number } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length < 8) return { label: `${8 - pw.length} more character${8 - pw.length === 1 ? "" : "s"} needed`, tone: "text-faint", score: 0 };
  if (score <= 2) return { label: "Okay — a longer password is safer", tone: "text-warn", score };
  if (score <= 3) return { label: "Good password", tone: "text-good", score };
  return { label: "Strong password", tone: "text-good", score };
}

function PasswordField({ value, onChange, autoComplete, showHint, label = "Password" }: { value: string; onChange: (v: string) => void; autoComplete: string; showHint?: boolean; label?: string }) {
  const [visible, setVisible] = useState(false);
  const s = strength(value);
  return (
    <div>
      <div className="relative">
        <Field
          label={label}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          minLength={showHint ? 8 : undefined}
          maxLength={128}
          inputClassName="pr-14"
          required
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute bottom-1 right-1 min-h-11 rounded-xl px-3 text-sm font-semibold text-brand"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {showHint && value && (
        <div className="mt-2 flex items-center gap-2" aria-live="polite">
          <div className="flex gap-1" aria-hidden>
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={`h-1.5 w-8 rounded-full ${s.score >= i ? (s.score <= 2 ? "bg-warn" : "bg-good") : "bg-surface-2"}`} />
            ))}
          </div>
          <span className={`text-sm ${s.tone}`}>{s.label}</span>
        </div>
      )}
    </div>
  );
}

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await signIn("/auth/login", { email, password });
      if (r.verificationRequired) {
        setPendingEmail(r.email ?? email);
        setBusy(false);
        return;
      }
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  if (pendingEmail) return <CodeStep email={pendingEmail} onDone={() => navigate("/", { replace: true })} />;

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to see your month.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
        <Link to="/forgot" state={{ email }} className="-mt-2 self-end text-sm font-semibold text-brand">
          Forgot password?
        </Link>
        {error && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
            {error}
          </p>
        )}
        <Button type="submit" big block loading={busy} className="mt-2">
          Sign in
        </Button>
        <p className="text-center text-sm text-muted">
          New here?{" "}
          <Link to="/signup" className="font-semibold text-brand">
            Create an account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adult, setAdult] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [updates, setUpdates] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const navigate = useNavigate();
  const ready = email.includes("@") && password.length >= 8 && adult && policy;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    try {
      const r = await signIn("/auth/register", { email, password, age_confirmed: adult, accept_policy: policy, email_updates: updates });
      if (r.verificationRequired) {
        setPendingEmail(r.email ?? email);
        setBusy(false);
        return;
      }
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  if (pendingEmail) return <CodeStep email={pendingEmail} onDone={() => navigate("/", { replace: true })} />;

  return (
    <AuthShell title="Create your account" subtitle="Takes under a minute. No card, no spam.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <PasswordField value={password} onChange={setPassword} autoComplete="new-password" showHint />
        <div className="mt-1 flex flex-col gap-1">
          <Check checked={adult} onChange={setAdult}>
            I'm 18 or older
          </Check>
          <Check checked={policy} onChange={setPolicy}>
            I agree to the{" "}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault(); // don't toggle the checkbox, and don't leave the page
                setShowPolicy(true);
              }}
              className="font-semibold text-brand underline"
            >
              privacy policy and terms
            </button>
          </Check>
          <Check checked={updates} onChange={setUpdates}>
            Email me Cashthenics updates and habit challenges via Brevo (optional). Turn off anytime in Profile.
          </Check>
        </div>
        {error && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
            {error}
          </p>
        )}
        <Button type="submit" big block loading={busy} disabled={!ready} className="mt-2">
          Create account
        </Button>
        <p className="text-center text-sm text-muted">
          Already have one?{" "}
          <Link to="/login" className="font-semibold text-brand">
            Sign in
          </Link>
        </p>
      </form>
      <Sheet open={showPolicy} onClose={() => setShowPolicy(false)} title="Your data, in plain words">
        <PrivacyContent />
        <Button
          big
          block
          className="mt-6"
          onClick={() => {
            setPolicy(true);
            setShowPolicy(false);
          }}
        >
          I agree
        </Button>
      </Sheet>
    </AuthShell>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[15px]">
      {/* Themed checkbox: native ones render as flat grey squares in dark mode. */}
      <span className="relative grid h-6 w-6 shrink-0 place-items-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-md border-2 border-muted bg-surface transition-colors checked:border-brand checked:bg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        />
        <svg viewBox="0 0 24 24" aria-hidden className="pointer-events-none relative h-4 w-4 text-brand-ink opacity-0 peer-checked:opacity-100">
          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="leading-snug">{children}</span>
    </label>
  );
}

/** Second step of first-time sign-in: enter the 6-digit code we emailed. */
function CodeStep({ email, onDone }: { email: string; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (code.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      await verifyEmail(email, code);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    setNote("");
    try {
      await resendCode(email);
      setNote("If that email can receive codes, a new one is on its way.");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <AuthShell title="Check your email" subtitle={`We sent a 6-digit code to ${email}. It expires in 10 minutes.`}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          maxLength={6}
          required
        />
        {error && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="text-sm text-muted">
            {note}
          </p>
        )}
        <Button type="submit" big block loading={busy} disabled={code.length !== 6} className="mt-2">
          Verify and continue
        </Button>
        <button type="button" onClick={resend} className="min-h-11 text-sm font-semibold text-brand">
          Send a new code
        </button>
      </form>
    </AuthShell>
  );
}

/**
 * Forgot password: email → emailed 6-digit code + new password → signed in.
 * The first step never says whether the email has an account (the server answers the same way).
 */
export function ForgotPassword() {
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(((location.state as { email?: string } | null)?.email ?? "").trim());
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0); // seconds until another code can be requested (server allows one a minute)

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  async function request(e?: FormEvent) {
    e?.preventDefault();
    const to = email.trim().toLowerCase();
    if (!to) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      await forgotPassword(to);
      setSentTo(to);
      setWait(60);
      if (e === undefined) setNote("A new code is on its way. Only the newest code works.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    if (code.length !== 6 || password.length < 8) return;
    setBusy(true);
    setError("");
    try {
      await resetPassword(sentTo, code, password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  if (!sentTo)
    return (
      <AuthShell title="Reset your password" subtitle="Enter the email you signed up with. We'll send a 6-digit code to it.">
        <form onSubmit={request} className="flex flex-col gap-4">
          <Field label="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          {error && (
            <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
              {error}
            </p>
          )}
          <Button type="submit" big block loading={busy} className="mt-2">
            Send code
          </Button>
          <p className="text-center text-sm text-muted">
            Remembered it?{" "}
            <Link to="/login" className="font-semibold text-brand">
              Sign in
            </Link>
          </p>
        </form>
      </AuthShell>
    );

  return (
    <AuthShell
      title="Check your email"
      subtitle={`If ${sentTo} has an account, we've sent it a 6-digit code. It expires in 10 minutes. Check spam if it hasn't arrived.`}
    >
      <form onSubmit={reset} className="flex flex-col gap-4">
        <Field
          label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          maxLength={6}
          required
        />
        <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" showHint />
        <p className="-mt-2 text-xs text-faint">This signs you out on every other device.</p>
        {error && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="text-sm text-muted">
            {note}
          </p>
        )}
        <Button type="submit" big block loading={busy} disabled={code.length !== 6 || password.length < 8} className="mt-2">
          Set new password
        </Button>
        <button type="button" onClick={() => request()} disabled={wait > 0 || busy} className="min-h-11 text-sm font-semibold text-brand disabled:text-faint">
          {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
        </button>
        <button
          type="button"
          onClick={() => {
            setSentTo("");
            setCode("");
            setError("");
            setNote("");
          }}
          className="min-h-11 text-sm text-muted"
        >
          Use a different email
        </button>
      </form>
    </AuthShell>
  );
}
