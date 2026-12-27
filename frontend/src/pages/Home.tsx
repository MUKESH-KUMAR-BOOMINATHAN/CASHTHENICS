import { Link, useNavigate } from "react-router-dom";
import { EmailUpdates } from "../components/EmailUpdates";
import { api } from "../lib/api";
import { friendlyDate, plural, rupees, shortDate, showMonthEndWrapped, toNum } from "../lib/format";
import { useDashboard, useMeta, useRefreshAll } from "../lib/queries";
import type { Budget, Dashboard, PocketToday } from "../lib/types";
import { useAddExpense } from "../components/AddExpense";
import { QuickExpense } from "../components/QuickExpense";
import { CategoryBars, DailyBars } from "../components/Charts";
import { HabitRow } from "../components/HabitRow";
import { InstallNudge } from "../components/InstallHelper";
import { Button, ButtonLink, Card, CardTitle, Empty, Progress, Skeleton } from "../components/ui";

export default function Home() {
  const { data, isLoading, refetch } = useDashboard();
  if (isLoading) return <HomeSkeleton />;
  // Only when there is nothing at all to show. A failed refresh keeps the last saved numbers on screen
  // (the offline banner says how old they are).
  if (!data)
    return (
      <div className="p-6">
        <Empty emoji="📡" title="Couldn't load your month" body="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />
      </div>
    );
  return <HomeView d={data} />;
}

function HomeView({ d }: { d: Dashboard }) {
  const { openAdd, openEdit } = useAddExpense();
  const { data: meta } = useMeta();
  const navigate = useNavigate();
  const emojiFor = (k: string) => meta?.categories.find((c) => c.key === k)?.emoji ?? "✨";
  const firstRunDone = d.first_run.expense && d.first_run.habit && d.first_run.goal;

  return (
    <div className="flex flex-col gap-4 px-4">
      <header className="safe-top flex items-center justify-between pt-5">
        <div className="min-w-0">
          <p className="text-sm text-muted">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="truncate text-2xl font-bold tracking-tight">
            {d.greeting}
            {d.name ? `, ${d.name}` : ""}
          </h1>
        </div>
        <Link to="/settings" aria-label="Settings and privacy" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface text-lg font-bold text-brand">
          {(d.name || "⚙").slice(0, 1).toUpperCase()}
        </Link>
      </header>

      <BudgetHero b={d.budget} alerts={d.alerts} />

      <QuickExpense today={d.today} spentToday={d.budget.spent_today} />

      {showMonthEndWrapped(d.today) && (
        <WrappedTeaser
          to={`/wrapped/month/${d.budget.month_start}`}
          title="Your Wrapped so far"
          sub={`${shortDate(d.budget.month_start)} – ${shortDate(d.today)} · View your recap`}
        />
      )}

      <EmailUpdates invite />
      <InstallNudge />

      {!firstRunDone && (
        <Card>
          <CardTitle>Let's get you set up</CardTitle>
          <ol className="flex flex-col gap-1">
            <Step done={d.first_run.expense} label="Log your first expense" onClick={() => openAdd()} />
            <Step done={d.first_run.habit} label="Pick a habit to track" onClick={() => navigate("/habits?add=1")} />
            <Step done={d.first_run.goal} label="Set a savings goal" onClick={() => navigate("/money?tab=plan&goal=1")} />
          </ol>
        </Card>
      )}

      {/* Habits today */}
      <Card>
        <CardTitle
          action={
            d.habits.weekly_score !== null && (
              <span className="text-sm text-muted">
                Week score <strong className="text-ink">{d.habits.weekly_score}%</strong>
                {d.habits.score_change !== null && d.habits.score_change !== 0 && (
                  <span className={d.habits.score_change > 0 ? "text-good" : "text-muted"}>
                    {" "}
                    {d.habits.score_change > 0 ? "▲" : "▼"}
                    {Math.abs(d.habits.score_change)}
                  </span>
                )}
              </span>
            )
          }
        >
          Today's habits {d.habits.total_today > 0 && <span className="font-normal text-muted">· {d.habits.done_today}/{d.habits.total_today}</span>}
        </CardTitle>
        {d.habits.habits.length === 0 ? (
          <Empty emoji="🌱" title="No habits yet" body="Start with one or two: water, sleep, or a home-cooked meal." action={<ButtonLink to="/habits?add=1" variant="secondary">Add a habit</ButtonLink>} />
        ) : (
          <div className="-my-1 divide-y divide-line">
            {d.habits.habits.slice(0, 5).map((h) => (
              <HabitRow key={h.id} habit={h} day={d.habits.today} compact />
            ))}
          </div>
        )}
      </Card>

      {/* Spending */}
      <Card>
        <CardTitle action={<Link to="/money" className="text-sm font-semibold text-brand">See all</Link>}>Where it went</CardTitle>
        {d.categories.length === 0 ? (
          <Empty emoji="🧾" title="Nothing spent yet this month" body="Tap + after you pay for something. It takes a few seconds." action={<Button variant="secondary" onClick={() => openAdd()}>Add expense</Button>} />
        ) : (
          <div className="flex flex-col gap-6">
            {toNum(d.budget.refunds_applied)>0 && <p className="text-sm text-muted">Purchases before refunds · {rupees(d.budget.gross_spent)}</p>}
            <CategoryBars rows={d.categories} emojiFor={emojiFor} total={toNum(d.budget.gross_spent ?? d.budget.spent)} />
            <div>
              <p className="mb-1 text-sm font-medium text-muted">Day by day</p>
              <DailyBars days={d.daily} today={d.today} planPerDay={Math.max(toNum(d.budget.spendable), 0) / d.budget.days_total} />
            </div>
          </div>
        )}
      </Card>

      {/* Goals */}
      {d.goals.length > 0 && (
        <Card>
          <CardTitle action={<Link to="/money?tab=plan" className="text-sm font-semibold text-brand">Manage</Link>}>Saving for</CardTitle>
          <ul className="flex flex-col gap-4">
            {d.goals.map((g) => (
              <li key={g.id}>
                <div className="mb-1.5 flex justify-between gap-3 text-[15px]">
                  <span className="min-w-0 truncate">
                    <span aria-hidden>{g.emoji} </span>
                    {g.name}
                  </span>
                  <span className="num shrink-0 whitespace-nowrap text-muted">
                    <strong className="text-ink">{rupees(g.saved)}</strong> / {rupees(g.target_amount)}
                  </span>
                </div>
                <Progress value={g.pct} tone="accent" label={`${g.name} progress`} />
                {g.projected_date && <p className="mt-1 text-xs text-faint">At this pace: {shortDate(g.projected_date)}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Recent */}
      {d.recent.length > 0 && (
        <Card>
          <CardTitle action={<Link to="/money" className="text-sm font-semibold text-brand">All expenses</Link>}>Recent</CardTitle>
          <ul className="-my-1 divide-y divide-line">
            {d.recent.map((e) => (
              <li key={e.id}>
                <button onClick={() => openEdit(e)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:opacity-70">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-surface-2 text-xl" aria-hidden>
                    {emojiFor(e.category)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{e.note || meta?.categories.find((c) => c.key === e.category)?.label}</span>
                    <span className="text-sm text-faint">{friendlyDate(e.spent_on, d.today)}</span>
                  </span>
                  <span className="num shrink-0 font-semibold">{rupees(e.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function BudgetHero({ b, alerts }: { b: Budget; alerts: Dashboard["alerts"] }) {
  const refreshAll = useRefreshAll();
  const spendable = toNum(b.spendable);
  const usedPct = spendable > 0 ? (toNum(b.spent) / spendable) * 100 : 0;
  // Keep daily amounts consistent with the server's paise-precision budget.
  const leftToday = toNum(b.left_today);
  const allowance = toNum(b.daily_allowance);
  const limit = toNum(b.daily_limit);
  const held = toNum(b.pocket_held);

  const status = {
    ok: { icon: "🟢", text: "On track", tone: "brand" as const },
    tight: { icon: "🟡", text: "Getting close", tone: "warn" as const },
    over: { icon: "🔴", text: `Over by ${rupees(b.over_by)}`, tone: "bad" as const },
    no_room: { icon: "ℹ️", text: "No spending room set", tone: "brand" as const },
  }[b.state];

  return (
    <section className="rounded-[28px] bg-brand p-5 text-brand-ink" aria-label="Budget">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium opacity-85">Safe to spend today</p>
        <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
          <span aria-hidden>{status.icon} </span>
          {status.text}
        </span>
      </div>
      {b.state === "no_room" ? (
        <p className="mt-2 text-lg font-semibold leading-snug">
          {b.opening_mode
            ? "Your starting budget has no room left to spend. Review the amounts in Money."
            : toNum(b.salary) === 0 && toNum(b.credits) === 0
            ? "Add your monthly income in Settings to see a daily amount. Tracking still works."
            : "Fixed costs and savings cover all your income this cycle. Review your plan in Money."}
        </p>
      ) : (
        <>
          <p className="num mt-1 text-[clamp(1.5rem,8vw,2.75rem)] break-words font-extrabold leading-none tracking-tight">{rupees(Math.max(leftToday, 0))}</p>
          <p className="mt-2 text-sm opacity-85">
            {leftToday < 0
              ? limit > 0
                ? `Today is ${rupees(-leftToday)} over your limit. No stress — it comes out of your buffer first.`
                : `Today is ${rupees(-leftToday)} over its share. Check your remaining budget in Money.`
              : toNum(b.spent_today) > 0
                ? `${rupees(toNum(b.spent_today))} spent today out of ${rupees(allowance)}`
                : limit > 0 && allowance >= limit
                  ? `Your daily limit is ${rupees(allowance)}`
                  : limit > 0
                    ? `Your limit is ${rupees(limit)}, but the month has ${rupees(allowance)} a day left`
                    : `Your daily share is ${rupees(allowance)} for the next ${plural(b.days_left, "day")}`}
          </p>
          {b.pockets.length > 0 && <Pockets pockets={b.pockets} held={held} free={toNum(b.free_left_today)} />}
        </>
      )}

      <div className="mt-5 rounded-2xl bg-black/10 p-3.5">
        <div className="mb-2 flex flex-wrap justify-between gap-x-3 text-sm">
          <span>
            <strong className="num">{rupees(b.spent)}</strong> <span className="opacity-80">of {rupees(Math.max(spendable, 0))}</span>
          </span>
          <span className="opacity-85">{plural(b.days_left, "day")} left</span>
        </div>
        {toNum(b.refunds_applied)>0 && <p className="mb-2 text-sm">After {rupees(b.refunds_applied)} in refunds</p>}
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Month budget used" aria-valuenow={Math.min(100, Math.round(usedPct))} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full ${b.state === "over" ? "bg-[#ffb4ab]" : "bg-accent"}`} style={{ width: `${Math.min(usedPct, 100)}%` }} />
        </div>
        <p className="mt-2 text-sm opacity-85">
          {b.state === "over"
            ? "You've gone past this month's plan. That's useful to know — next month we start fresh."
            : `${rupees(b.money_left)} left for the month`}
        </p>
        {limit > 0 && b.state !== "over" && (
          <p className="mt-1 text-sm opacity-85">
            Buffer: <strong className="num">{rupees(toNum(b.buffer))}</strong> if you keep to {rupees(limit)} a day
          </p>
        )}
      </div>

      {alerts.map((a) => (
        <div key={a.id} className="mt-3 flex items-center gap-3 rounded-2xl bg-surface p-3 text-sm text-ink">
          <span aria-hidden>{a.threshold >= 100 ? "⚠️" : "👀"}</span>
          <span className="flex-1">
            {a.threshold >= 100 ? `You've reached your ${a.label.toLowerCase()} limit for this month.` : `${a.label} is at ${a.threshold}% of its limit.`}
          </span>
          <button
            onClick={async () => {
              await api(`/alerts/${a.id}/seen`, { method: "POST" }).catch(() => {});
              refreshAll();
            }}
            className="min-h-10 rounded-xl px-2 font-semibold text-brand"
          >
            Got it
          </button>
        </div>
      ))}
    </section>
  );
}

/** Daily pockets: a fixed amount per category that starts full every day. */
function Pockets({ pockets, held, free }: { pockets: PocketToday[]; held: number; free: number }) {
  const { openAdd } = useAddExpense();
  const { data: meta } = useMeta();
  return (
    <div className="mt-4 flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {pockets.map((p) => {
          const c = meta?.categories.find((x) => x.key === p.category);
          const left = toNum(p.left);
          const amount = toNum(p.daily_amount);
          // Prefill what's left of the pocket (or the full amount); the user still taps Save.
          const prefill = left > 0 ? String(left) : undefined;
          return (
            <li key={p.category} className="flex items-center gap-3 rounded-2xl bg-white/15 px-3 py-2">
              <span className="text-xl" aria-hidden>
                {c?.emoji ?? "✨"}
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-semibold">{c?.label ?? p.category}</span>
                <span className="opacity-85">
                  {left > 0
                    ? toNum(p.spent_today) > 0
                      ? `${rupees(left)} left of ${rupees(amount)}`
                      : `${rupees(amount)} for today`
                    : left === 0
                      ? "Used for today"
                      : `${rupees(-left)} over today's ${rupees(amount)}`}
                </span>
              </span>
              <button
                onClick={() => openAdd({ category: p.category, amount: prefill })}
                className="min-h-10 shrink-0 rounded-xl bg-white/20 px-3 text-sm font-semibold active:bg-white/30"
                aria-label={prefill ? `Log ${rupees(prefill)} for ${c?.label ?? p.category}` : `Log more for ${c?.label ?? p.category}`}
              >
                {prefill ? `Log ${rupees(prefill)}` : "Log more"}
              </button>
            </li>
          );
        })}
      </ul>
      {held > 0 && (
        <p className="text-sm opacity-85">
          {rupees(held)} kept for pockets · {rupees(Math.max(free, 0))} free for anything else
        </p>
      )}
    </div>
  );
}

function WrappedTeaser({ to, title, sub }: { to: string; title: string; sub: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-4 rounded-3xl bg-accent-soft p-4 text-ink active:opacity-90"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/25 text-2xl" aria-hidden>
        🎁
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{title}</span>
        <span className="text-sm text-muted">{sub}</span>
      </span>
      <span aria-hidden className="text-xl">
        ›
      </span>
    </Link>
  );
}

function Step({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} disabled={done} className="flex min-h-12 w-full items-center gap-3 text-left">
        <span className={`grid h-7 w-7 place-items-center rounded-full border-2 text-sm ${done ? "border-brand bg-brand text-brand-ink" : "border-line"}`} aria-hidden>
          {done ? "✓" : ""}
        </span>
        <span className={done ? "text-faint line-through" : "font-medium"}>{label}</span>
        {!done && <span className="ml-auto text-brand" aria-hidden>›</span>}
      </button>
    </li>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-8" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-12 w-48" />
      <Skeleton className="h-64 w-full !rounded-[28px]" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
