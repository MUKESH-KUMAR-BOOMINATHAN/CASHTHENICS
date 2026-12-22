import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-brand-ink active:opacity-90 disabled:opacity-50",
  accent: "bg-accent text-[#2b1d00] active:opacity-90 disabled:opacity-50",
  secondary: "bg-surface-2 text-ink active:bg-line disabled:opacity-50",
  ghost: "bg-transparent text-brand active:bg-brand-soft disabled:opacity-50",
  danger: "bg-bad-soft text-bad active:opacity-90 disabled:opacity-50",
};

export function Button({
  variant = "primary",
  block,
  big,
  className = "",
  loading,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean; big?: boolean; loading?: boolean }) {
  return (
    <button
      type="button" // never submits a surrounding form unless a caller asks for type="submit"
      {...rest}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition select-none
        ${big ? "min-h-14 px-6 text-lg" : "min-h-12 px-4 text-base"} ${block ? "w-full" : ""} ${variants[variant]} ${className}`}
    >
      {loading ? <Spinner /> : children}
    </button>
  );
}

/** A link that looks like a Button. Avoids nesting a <button> inside an <a>, which is invalid and gives two tab stops. */
export function ButtonLink({
  variant = "primary",
  block,
  big,
  className = "",
  ...rest
}: LinkProps & { variant?: Variant; block?: boolean; big?: boolean }) {
  return (
    <Link
      {...rest}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition select-none
        ${big ? "min-h-14 px-6 text-lg" : "min-h-12 px-4 text-base"} ${block ? "flex w-full" : ""} ${variants[variant]} ${className}`}
    />
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
    />
  );
}

export function Card({ children, className = "", ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section {...rest} className={`rounded-3xl bg-surface p-4 shadow-[0_1px_0_var(--line)] ${className}`}>
      {children}
    </section>
  );
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="min-w-0 text-[15px] font-semibold text-ink">{children}</h2>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Progress({
  value,
  tone = "brand",
  label,
  height = 10,
}: {
  value: number;
  tone?: "brand" | "warn" | "bad" | "good" | "accent";
  label: string;
  height?: number;
}) {
  const pct = Math.max(0, Math.min(100, value));
  const color = { brand: "bg-brand", warn: "bg-warn", bad: "bg-bad", good: "bg-good", accent: "bg-accent" }[tone];
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="w-full overflow-hidden rounded-full bg-surface-2"
      style={{ height }}
    >
      <div className={`h-full rounded-full ${color} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton ${className}`} />;
}

export function Empty({ emoji, title, body, action }: { emoji: string; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-center">
      <div className="text-4xl" aria-hidden>
        {emoji}
      </div>
      <p className="font-semibold">{title}</p>
      {body && <p className="max-w-72 text-sm text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  prefix,
  className = "",
  inputClassName = "",
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; prefix?: string; inputClassName?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-muted">
        {label}
      </label>
      <div
        className={`flex min-h-13 items-center rounded-2xl border bg-surface px-4 ${
          error ? "border-bad" : "border-line focus-within:border-brand"
        }`}
      >
        {prefix && <span className="mr-1 text-muted">{prefix}</span>}
        <input
          id={id}
          {...input}
          aria-invalid={!!error || undefined}
          aria-describedby={hint || error ? `${id}-hint` : undefined}
          className={`w-full min-w-0 bg-transparent py-3 text-ink outline-none placeholder:text-faint ${inputClassName}`}
        />
      </div>
      {(hint || error) && (
        <p id={`${id}-hint`} className={`mt-1 text-sm ${error ? "text-bad" : "text-faint"}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function Chip({
  selected,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      {...rest}
      className={`min-h-11 rounded-full border px-3.5 text-sm font-medium transition ${
        selected ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-ink active:bg-surface-2"
      } ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Bottom sheet. Closes on backdrop tap, Escape, and the Android back button
 * (it pushes a history entry while open, so "back" closes the sheet instead of leaving the page).
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const marker = { ctSheet: Math.random() };
    history.pushState(marker, "");
    let closedByBack = false;
    const onPop = () => {
      closedByBack = true;
      closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const prevFocus = document.activeElement as HTMLElement | null;
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (!closedByBack && history.state?.ctSheet === marker.ctSheet) history.back();
      // Return focus for keyboard users only. On touch phones, typing on the on-screen keyboard
      // makes the browser draw a focus ring on the restored button (the stuck yellow box on "+").
      if (!window.matchMedia?.("(pointer: coarse)").matches) prevFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-hidden className="anim-fade absolute inset-0 bg-black/45" onClick={onClose} tabIndex={-1} />
      <div
        ref={panel}
        className="anim-sheet safe-bottom relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-bg"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between bg-bg px-5 pb-2 pt-3">
          <div aria-hidden className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-line" />
          <h2 className="min-w-0 pt-3 text-lg font-bold leading-snug">{title}</h2>
          <button onClick={onClose} className="mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted active:bg-surface-2" aria-label="Close">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="px-5 pb-6">{children}</div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="grid rounded-2xl bg-surface-2 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-10 rounded-xl text-sm font-semibold transition ${
            value === o.value ? "bg-surface text-ink shadow-sm" : "text-muted"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="safe-top flex items-end justify-between gap-3 px-4 pb-3 pt-5">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
