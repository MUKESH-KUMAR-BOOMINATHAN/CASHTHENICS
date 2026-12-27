import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toBlob } from "html-to-image";
import { api, errorMessage } from "../lib/api";
import { parseISO, plural, rupees, rupeesShort, shortDate, toNum } from "../lib/format";
import { celebrate, tap } from "../lib/haptics";
import { useMeta } from "../lib/queries";
import type { MonthWrap, Wrap, YearWrap } from "../lib/types";
import { Button, Spinner } from "../components/ui";

const SLIDE_MS = 6500;
const BG = {
  teal: "linear-gradient(160deg,#0b3f39 0%,#0f5f56 55%,#1f8a70 100%)",
  plum: "linear-gradient(160deg,#2a1745 0%,#4b2a7b 50%,#b04a8a 100%)",
  sunset: "linear-gradient(160deg,#5a1f12 0%,#a2461f 50%,#e0703f 100%)",
  night: "linear-gradient(160deg,#0c1530 0%,#1d3f72 55%,#2f6cc0 100%)",
  gold: "linear-gradient(160deg,#3d2608 0%,#7a4d10 50%,#b9791d 100%)",
  forest: "linear-gradient(160deg,#16260e 0%,#2f4a1d 50%,#55812c 100%)",
  ink: "linear-gradient(160deg,#0d1513 0%,#17201e 50%,#0f5f56 100%)",
  party: "linear-gradient(160deg,#5b1d4a 0%,#b04a8a 45%,#ef7d57 80%,#f5b942 100%)",
};

type Slide = { key: string; bg: string; body: ReactNode };

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Animated number that counts up once when shown. */
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [n, setN] = useState(prefersReducedMotion() ? value : 0);
  useEffect(() => {
    if (prefersReducedMotion()) return setN(value);
    let raf = 0;
    const start = performance.now();
    const dur = 1100;
    const step = (t: number) => {
      const p = Math.min((t - start) / dur, 1);
      setN(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(n)}</>;
}

const Kicker = ({ children }: { children: ReactNode }) => (
  <p className="text-sm font-bold uppercase tracking-[0.18em] text-white/75">{children}</p>
);
const Big = ({ children }: { children: ReactNode }) => (
  <p className="num mt-3 text-[clamp(38px,13vw,56px)] font-black leading-[1.05] tracking-tight [overflow-wrap:anywhere]">{children}</p>
);
const Lead = ({ children }: { children: ReactNode }) => <p className="mt-4 text-xl font-semibold leading-snug text-white/95">{children}</p>;
const Small = ({ children }: { children: ReactNode }) => <p className="mt-3 text-base leading-relaxed text-white/80">{children}</p>;

export default function WrappedStory() {
  const { kind, id } = useParams<{ kind: "month" | "year"; id: string }>();
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({
    queryKey: ["wrap", kind, id],
    queryFn: () => api<Wrap>(kind === "year" ? `/wrapped/year?year=${id}` : `/wrapped/month?start=${id}`),
  });

  const close = useCallback(() => navigate("/wrapped", { replace: true }), [navigate]);

  if (isLoading)
    return (
      <div className="fixed inset-0 grid place-items-center text-white" style={{ background: BG.teal }}>
        <div className="flex flex-col items-center gap-3">
          <Spinner />
          <p className="text-white/80">Wrapping up your story…</p>
        </div>
      </div>
    );
  if (!data)
    return (
      <div className="fixed inset-0 grid place-items-center p-8 text-center text-white" style={{ background: BG.teal }}>
        <div>
          <p className="text-lg font-semibold">{error ? errorMessage(error) : "Nothing to show yet."}</p>
          <Button className="mt-4" variant="secondary" onClick={close}>
            Back
          </Button>
        </div>
      </div>
    );
  return <Story data={data} onClose={close} />;
}

function Story({ data, onClose }: { data: Wrap; onClose: () => void }) {
  const { data: meta } = useMeta();
  const emoji = (k: string) => meta?.categories.find((c) => c.key === k)?.emoji ?? "✨";
  const slides = useMemo(() => buildSlides(data, emoji), [data, meta]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const auto = !prefersReducedMotion();
  const holdStart = useRef(0);
  const last = slides.length - 1;

  const go = useCallback(
    (delta: number) => {
      setI((cur) => {
        const next = Math.min(Math.max(cur + delta, 0), last);
        if (next !== cur) tap(5);
        return next;
      });
    },
    [last],
  );

  // Auto-advance (not on the last slide, not while held, not with reduced motion).
  useEffect(() => {
    if (!auto || paused || i >= last) return;
    const t = window.setTimeout(() => go(1), SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [i, paused, auto, last, go]);

  useEffect(() => {
    if (slides[i]?.key === "personality") celebrate();
  }, [i, slides]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") go(1);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose]);

  const slide = slides[i];
  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black" role="region" aria-roledescription="story" aria-label={`${data.label} Wrapped`}>
      <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden text-white" style={{ background: slide.bg, transition: "background 400ms" }}>
        {/* Progress */}
        <div className="safe-top absolute inset-x-0 top-0 z-20 px-3 pt-3">
          <div className="flex gap-1" aria-hidden>
            {slides.map((s, idx) => (
              <div key={s.key} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
                <div
                  key={`${idx}-${i}-${paused}`}
                  className="h-full origin-left rounded-full bg-white"
                  style={
                    idx < i
                      ? { transform: "scaleX(1)" }
                      : idx === i && auto && i < last
                        ? { animation: `story-progress ${SLIDE_MS}ms linear forwards`, animationPlayState: paused ? "paused" : "running" }
                        : idx === i
                          ? { transform: "scaleX(1)" }
                          : { transform: "scaleX(0)" }
                  }
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-semibold text-white/85">
              Cashthenics · {data.label}
              {!data.complete && " (so far)"}
            </span>
            <button onClick={onClose} aria-label="Close Wrapped" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-black/20 active:bg-black/30">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Slide */}
        <div key={slide.key} className="anim-pop relative z-0 flex min-h-0 flex-1 flex-col overflow-y-auto px-7 pb-20 pt-24" aria-live="polite">
          <div className="my-auto">{slide.body}</div>
        </div>

        {/* Tap zones (hidden on the share slide so its buttons work) */}
        {i < last && (
          <div
            className="absolute inset-x-0 bottom-0 top-24 z-10 flex"
            onPointerDown={() => {
              holdStart.current = Date.now();
              setPaused(true);
            }}
            onPointerUp={() => setPaused(false)}
            onPointerLeave={() => setPaused(false)}
            onPointerCancel={() => setPaused(false)}
          >
            <button className="h-full w-1/3" aria-label="Previous" onClick={() => Date.now() - holdStart.current < 300 && go(-1)} />
            <button className="h-full w-2/3" aria-label="Next" onClick={() => Date.now() - holdStart.current < 300 && go(1)} />
          </div>
        )}
        {i < last && (
          <p className="safe-bottom pointer-events-none absolute inset-x-0 bottom-4 z-20 text-center text-xs text-white/60">
            Tap to continue · hold to pause
          </p>
        )}
        {i === last && (
          <button onClick={() => go(-1)} className="safe-bottom absolute bottom-3 left-3 z-20 min-h-11 rounded-full px-4 text-sm text-white/80">
            ‹ Back
          </button>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
function buildSlides(d: Wrap, emoji: (k: string) => string): Slide[] {
  const s: Slide[] = [];
  const isYear = d.kind === "year";
  const spent = toNum(d.spent);
  const spendable = toNum(d.spendable);
  const name = d.name ? `${d.name}, ` : "";
  const period = isYear ? `your ${d.label}` : d.complete ? `your ${d.label}` : `your month so far`;

  s.push({
    key: "intro",
    bg: BG.ink,
    body: (
      <>
        <p className="mb-3 text-6xl leading-[1.15]" aria-hidden>
          🎁
        </p>
        <Kicker>{isYear ? "Year in review" : d.complete ? "Monthly Wrapped" : "Mini Wrapped"}</Kicker>
        <p className="mt-3 text-[clamp(30px,10.5vw,42px)] font-black leading-[1.08] tracking-tight [overflow-wrap:anywhere]">
          {name}this is {period}.
        </p>
        <Small>
          {d.expense_count > 0
            ? `${plural(d.expense_count, "expense")} logged. Let's see what they say about you.`
            : "Not much logged yet, but every story starts somewhere."}
        </Small>
      </>
    ),
  });

  if (d.expense_count === 0) {
    s.push(personalitySlide(d));
    s.push({ key: "share", bg: BG.ink, body: <ShareSlide d={d} emoji={emoji} /> });
    return s;
  }

  // Total spent
  const within = isYear ? toNum(d.under_by) >= 0 : (d as MonthWrap).within_plan;
  const prev = d.kind === "month" ? d.previous : null;
  s.push({
    key: "spent",
    bg: BG.teal,
    body: (
      <>
        <Kicker>{toNum(d.refunds_applied)>0 ? "You spent after refunds" : "You spent"}</Kicker>
        <Big>
          <CountUp value={spent} format={(n) => rupees(n)} />
        </Big>
        {spendable > 0 ? (
          within ? (
            <Lead>
              and stayed within your plan, with <strong>{rupees(d.under_by)}</strong> to spare. 🎉
            </Lead>
          ) : (
            <Lead>
              That's {rupees(-toNum(d.under_by))} more than planned. Now you know exactly where it went — that's how good budgets begin.
            </Lead>
          )
        ) : (
          <Lead>across {plural(d.expense_count, "expense")}.</Lead>
        )}
        {prev && prev.change_pct !== null && (
          <Small>
            {prev.change_pct === 0
              ? `Exactly the same as ${prev.label}. Consistent!`
              : prev.change_pct < 0
                ? `${Math.abs(prev.change_pct)}% less than ${prev.label}. Nice going.`
                : `${prev.change_pct}% more than ${prev.label}.`}
          </Small>
        )}
        {d.kind === "year" && (
          <Small>
            {plural(d.months_tracked, "month")} tracked
            {d.months_within_plan > 0 ? `, ${d.months_within_plan} within plan` : ""}.
          </Small>
        )}
      </>
    ),
  });

  // Year: month by month chart
  if (d.kind === "year" && d.months.length > 1) s.push(yearMonthsSlide(d));

  // Top categories
  const top = d.categories.slice(0, 3);
  s.push({
    key: "cats",
    bg: BG.plum,
    body: (
      <>
        <Kicker>Where it went</Kicker>
        <p className="mt-3 text-3xl font-extrabold leading-tight">
          {emoji(top[0].key)} {top[0].label} took {top[0].share}%.
        </p>
        <ul className="mt-6 flex flex-col gap-4">
          {top.map((c, idx) => (
            <li key={c.key}>
              <div className="mb-1.5 flex justify-between text-base">
                <span>
                  <span className="mr-1 text-white/60">{idx + 1}.</span> {emoji(c.key)} {c.label}
                </span>
                <span className="num font-bold">{rupees(c.amount)}</span>
              </div>
              <div className="h-3 rounded-full bg-white/20">
                <div className="h-full rounded-full bg-white" style={{ width: `${Math.max(c.share, 3)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </>
    ),
  });

  // Biggest expense
  if (d.biggest_expense) {
    const b = d.biggest_expense;
    s.push({
      key: "biggest",
      bg: BG.sunset,
      body: (
        <>
          <Kicker>Biggest single spend</Kicker>
          <p className="mt-4 text-7xl leading-[1.15]" aria-hidden>
            {emoji(b.category)}
          </p>
          <Big>{rupees(b.amount)}</Big>
          <Lead>{b.note ? `“${b.note}”` : "One payment, one decision."}</Lead>
          <Small>on {parseISO(b.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</Small>
        </>
      ),
    });
  }

  // Patterns
  s.push({
    key: "patterns",
    bg: BG.night,
    body: (
      <>
        <Kicker>Your patterns</Kicker>
        <ul className="mt-5 flex flex-col gap-5">
          <Stat big={String(d.no_spend_days)} label={d.no_spend_days === 1 ? "no-spend day" : "no-spend days"} note={d.no_spend_days >= 5 ? "Wallet rest days. Love it." : "Days you didn't spend a rupee."} />
          {d.top_weekday && <Stat big={d.top_weekday} label="your biggest spending day" />}
          <Stat big={`${d.weekend_share}%`} label="spent on weekends" note={d.weekend_share >= 45 ? "Weekends are for living." : "Weekdays did most of the work."} />
          <Stat big={rupeesShort(d.avg_per_day)} label="average a day" />
        </ul>
      </>
    ),
  });

  // Food delivery
  if (d.food_delivery.count > 0) {
    const avg = toNum(d.food_delivery.amount) / d.food_delivery.count;
    const months = isYear ? Math.max((d as YearWrap).months_tracked, 1) : 1;
    const perMonth = d.food_delivery.count / months;
    s.push({
      key: "food",
      bg: BG.gold,
      body: (
        <>
          <Kicker>Food delivery</Kicker>
          <p className="mt-4 text-7xl leading-[1.15]" aria-hidden>
            🛵
          </p>
          <Big>{plural(d.food_delivery.count, "order")}</Big>
          <Lead>{rupees(d.food_delivery.amount)} in total, about {rupees(Math.round(avg))} each.</Lead>
          {perMonth >= 6 && (
            <Small>
              Swapping just 2 orders a week for mess food or something home-cooked would keep about {rupees(Math.round(avg * 8))} a month in your pocket.
            </Small>
          )}
        </>
      ),
    });
  }

  // Sent home
  if (toNum(d.sent_home) > 0) {
    s.push({
      key: "home",
      bg: BG.forest,
      body: (
        <>
          <Kicker>For family</Kicker>
          <p className="mt-4 text-7xl leading-[1.15]" aria-hidden>
            🏠
          </p>
          <Big>{rupees(d.sent_home)}</Big>
          <Lead>sent home. That's care, in rupees.</Lead>
        </>
      ),
    });
  }

  // Habits
  if (d.habits.habits.length > 0 && d.habits.checkins_done > 0) {
    const h = d.habits;
    s.push({
      key: "habits",
      bg: BG.teal,
      body: (
        <>
          <Kicker>Your habits</Kicker>
          <Big>
            <CountUp value={h.checkins_done} format={(n) => String(Math.round(n))} />
          </Big>
          <Lead>days of habits completed{h.completion !== null ? `, hitting ${h.completion}% of your targets.` : "."}</Lead>
          {h.best_habit && (
            <Small>
              Strongest: {h.best_habit.icon} {h.best_habit.name} — {h.best_habit.done_days} of {h.best_habit.days} days.
            </Small>
          )}
          {h.best_streak >= 2 && (
            <Small>
              Longest streak: 🔥 {h.best_streak} days of {h.best_streak_habit}.
            </Small>
          )}
        </>
      ),
    });
  }

  // Goals
  if (toNum(d.goals.saved_to_goals) > 0 || d.goals.goals_completed.length > 0) {
    s.push({
      key: "goals",
      bg: BG.plum,
      body: (
        <>
          <Kicker>Saving up</Kicker>
          <Big>{rupees(d.goals.saved_to_goals)}</Big>
          <Lead>put towards your goals.</Lead>
          {d.goals.goals_completed.length > 0 && (
            <Small>
              Goals reached: {d.goals.goals_completed.map((g) => `${g.emoji} ${g.name}`).join(", ")}. 🎉
            </Small>
          )}
        </>
      ),
    });
  }

  s.push(personalitySlide(d));
  s.push({ key: "share", bg: BG.ink, body: <ShareSlide d={d} emoji={emoji} /> });
  return s;
}

function personalitySlide(d: Wrap): Slide {
  return {
    key: "personality",
    bg: BG.party,
    body: (
      <div className="text-center">
        <Kicker>{d.kind === "year" ? "Your year's money personality" : "Your money personality"}</Kicker>
        <p className="mt-6 text-[clamp(72px,24vw,96px)] leading-[1.15]" aria-hidden>
          {d.personality.emoji}
        </p>
        <p className="mt-4 text-[clamp(30px,10vw,40px)] font-black leading-tight tracking-tight [overflow-wrap:anywhere]">{d.personality.title}</p>
        <Lead>{d.personality.line}</Lead>
      </div>
    ),
  };
}

function yearMonthsSlide(d: YearWrap): Slide {
  const max = Math.max(...d.months.map((m) => Math.max(toNum(m.spent), toNum(m.spendable))), 1);
  return {
    key: "months",
    bg: BG.night,
    body: (
      <>
        <Kicker>Month by month</Kicker>
        <p className="mt-3 text-3xl font-extrabold leading-tight">
          {d.best_month ? `${d.best_month.label} was your best month.` : "Your year, month by month."}
        </p>
        <div className="mt-6 flex h-48 items-end gap-1.5" role="img" aria-label="Spending per month">
          {d.months.map((m) => {
            const h = (toNum(m.spent) / max) * 100;
            const planH = (Math.max(toNum(m.spendable), 0) / max) * 100;
            return (
              <div key={m.start} className="relative flex h-full flex-1 flex-col items-center justify-end">
                {planH > 0 && <div className="absolute inset-x-0 border-t-2 border-dashed border-white/50" style={{ bottom: `calc(${planH}% + 18px)` }} />}
                <div className={`w-full rounded-t-md ${m.within_plan ? "bg-white" : "bg-white/55"}`} style={{ height: `calc(${Math.max(h, 2)}% - 18px)` }} />
                <span className="mt-1 h-4 text-[10px] text-white/75">{m.label.slice(0, 1)}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-white/75">Dashed line: your plan. Lighter bars went past it.</p>
        {d.biggest_month && <Small>Biggest month: {d.biggest_month.label}, {rupees(d.biggest_month.spent)}.</Small>}
      </>
    ),
  };
}

function Stat({ big, label, note }: { big: string; label: string; note?: string }) {
  return (
    <li>
      <p className="num text-[clamp(28px,9vw,36px)] font-black leading-tight">{big}</p>
      <p className="text-lg font-semibold text-white/90">{label}</p>
      {note && <p className="text-sm text-white/70">{note}</p>}
    </li>
  );
}

// ----------------------------------------------------------------------------
/** Final slide: a shareable card. Amounts are hidden by default to protect privacy. */
function ShareSlide({ d, emoji }: { d: Wrap; emoji: (k: string) => string }) {
  const [showAmounts, setShowAmounts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const card = useRef<HTMLDivElement>(null);
  const top = d.categories[0];
  const usedPct = toNum(d.spendable) > 0 ? Math.round((toNum(d.spent) * 100) / toNum(d.spendable)) : null;

  async function share() {
    if (!card.current) return;
    setBusy(true);
    setMsg("");
    let blob: Blob | null = null;
    try {
      // toBlob avoids fetch("data:…"), which the production Content-Security-Policy blocks.
      blob = await toBlob(card.current, { pixelRatio: 3, cacheBust: true });
    } catch {
      blob = null;
    }
    // Stop the spinner as soon as the image exists. The native share sheet can stay open
    // (or never report back on some phones), and the button must not spin while it does.
    setBusy(false);
    if (!blob) {
      setMsg("Couldn't create the image. Try a screenshot instead.");
      return;
    }
    const file = new File([blob], `cashthenics-wrapped-${d.label.replace(/\s+/g, "-").toLowerCase()}.png`, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: "My Cashthenics Wrapped", text: `My ${d.label} on Cashthenics: ${d.personality.title} ${d.personality.emoji}` });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // the user closed the share sheet
        // Sharing not allowed here: fall through to saving the image instead.
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setMsg("Image saved to your downloads.");
  }

  return (
    <div className="flex flex-col items-center">
      <div
        ref={card}
        className="w-full max-w-[320px] rounded-[28px] p-6 text-white"
        style={{ background: BG.party }}
      >
        <div className="flex items-center gap-2 text-sm font-bold text-white/90">
          <img src="/icon.svg" alt="" width={22} height={22} className="shrink-0 rounded-md" />
          Cashthenics Wrapped · {d.label}
        </div>
        <p className="mt-5 text-5xl leading-[1.15]" aria-hidden>
          {d.personality.emoji}
        </p>
        <p className="mt-2 text-[28px] font-black leading-tight [overflow-wrap:anywhere]">{d.personality.title}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <ShareStat
            label={showAmounts ? "Spent" : "Of plan used"}
            value={showAmounts ? rupees(d.spent) : usedPct !== null ? `${usedPct}%` : "—"}
          />
          <ShareStat label="Top spend" value={top ? `${emoji(top.key)} ${top.share}%` : "—"} />
          <ShareStat label="No-spend days" value={String(d.no_spend_days)} />
          <ShareStat label="Best streak" value={d.habits.best_streak ? `🔥 ${d.habits.best_streak}d` : "—"} />
        </div>
        {showAmounts && toNum(d.under_by) > 0 && <p className="mt-4 text-sm text-white/90">Stayed {rupees(d.under_by)} under plan 🎉</p>}
        <p className="mt-5 text-xs text-white/70">
          {shortDate(d.start)} – {shortDate(d.end)}
        </p>
      </div>

      <label className="mt-5 flex min-h-12 items-center gap-3 text-white/90">
        <input type="checkbox" checked={showAmounts} onChange={(e) => setShowAmounts(e.target.checked)} className="h-5 w-5 accent-white" />
        Show my rupee amounts on the card
      </label>
      <Button big variant="accent" className="mt-2 w-full max-w-[320px]" loading={busy} onClick={share}>
        Share my Wrapped
      </Button>
      {msg && <p className="mt-2 text-sm text-white/80">{msg}</p>}
      <p className="mt-3 max-w-[300px] text-center text-xs text-white/60">The image is made on your phone. Nothing is uploaded.</p>
    </div>
  );
}

function ShareStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/15 p-3">
      <p className="num truncate text-xl font-extrabold">{value}</p>
      <p className="text-xs text-white/80">{label}</p>
    </div>
  );
}
