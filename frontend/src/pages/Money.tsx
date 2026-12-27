import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../lib/api";
import { cleanAmountInput, friendlyDate, rupees, shortDate, toNum } from "../lib/format";
import { celebrate } from "../lib/haptics";
import { newClientId } from "../lib/offline";
import { keys, useDashboard, useExpenses, useGoals, useMeta, useRefreshAll, useWrappedIndex } from "../lib/queries";
import type { Budget, DailyPlan, Goal, LimitRow } from "../lib/types";
import { useAddExpense } from "../components/AddExpense";
import { useToast } from "../components/Toast";
import { Button, Card, CardTitle, Chip, Empty, Field, PageHeader, Progress, Segmented, Sheet, Skeleton } from "../components/ui";

export default function Money() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as "spent" | "credits" | "plan") || "spent";
  return (
    <div>
      <PageHeader title="Money" />
      <div className="px-4">
        <Segmented
          label="Money sections"
          value={tab}
          onChange={(v) => setParams(v === "spent" ? {} : { tab: v }, { replace: true })}
          options={[
            { value: "spent", label: "Expenses" },
            { value: "credits", label: "Credits" },
            { value: "plan", label: "Plan" },
          ]}
        />
      </div>
      <div className="mt-4 px-4">{tab === "spent" ? <ExpensesTab /> : tab === "credits" ? <CreditsTab /> : <PlanTab openGoal={params.get("goal") === "1"} />}</div>
    </div>
  );
}

type Credit = { id: number; amount: string; kind: string; received_on: string; note: string };

function CreditsTab() {
  const { data: dash } = useDashboard();
  const history = useQuery({ queryKey: ["credits"], queryFn: () => api<Credit[]>("/credits") });
  const refresh = useRefreshAll();
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState("Bonus");
  const [day, setDay] = useState("");
  const [key, setKey] = useState(newClientId);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const received = day || dash?.today || "";

  async function change(id?: number) {
    if (busy || (id && !window.confirm("Remove this credit and recalculate your budget?"))) return;
    setBusy(true);
    setMessage("");
    try {
      if (id) await api(`/credits/${id}`, { method: "DELETE" });
      else {
        await api("/credits", { method: "POST", body: { client_id: key, amount, kind, received_on: received } });
        setAmount("");
        setDay("");
        setKey(newClientId());
      }
      setMessage(id ? "Credit removed." : "Credit saved.");
      await Promise.all([history.refetch(), refresh()]);
    } catch (err) {
      setMessage(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return <div className="flex flex-col gap-4">
    <Card>
      <CardTitle>Credits this cycle</CardTitle>
      <p className="num text-3xl font-bold text-brand">{dash ? rupees(dash.budget.credits) : "…"}</p>
      {dash && toNum(dash.budget.refunds_applied)>0 && <p className="mt-2 text-sm text-muted">{rupees(dash.budget.refunds_applied)} in refunds reduced spending instead.</p>}
      <p className="my-3 text-sm text-muted">Add money you’ve received. Salary is already included from Settings. Skip transfers between your accounts.</p>
      <form className="grid gap-3" onSubmit={e => { e.preventDefault(); void change(); }}
        onChange={() => { setKey(newClientId()); setMessage(""); }}>
        <Field required disabled={busy} label="Amount received" prefix="₹" inputMode="decimal" value={amount}
          onChange={e => setAmount(cleanAmountInput(e.target.value))} />
        <label className="text-sm font-semibold">Source
          <select disabled={busy} className="mt-1 block min-h-12 w-full rounded-2xl border border-line bg-surface px-3"
            value={kind} onChange={e => setKind(e.target.value)}>
            {["Bonus", "Freelance", "Cashback", "Refund", "Gift", "Interest", "Other"].map(k => <option key={k}>{k}</option>)}
          </select>
        </label>
        <Field required disabled={busy} type="date" label="Received on" min="2000-01-01" max={dash?.today}
          value={received} onChange={e => setDay(e.target.value)} />
        <Button type="submit" loading={busy} disabled={!received || toNum(amount) <= 0}>Add credit</Button>
      </form>
      <p role="status" className="mt-2 text-sm">{message}</p>
    </Card>
    <Card>
      <CardTitle>All credits</CardTitle>
      {history.isError ? <Button variant="secondary" onClick={() => history.refetch()}>Retry loading credits</Button>
        : history.isLoading ? <Skeleton className="h-12" /> : !history.data?.length ? <p>No credits recorded yet.</p>
        : history.data.map(c => <div key={c.id} className="flex items-center justify-between gap-2 border-b border-line py-2">
          <div className="min-w-0 break-words">{c.kind}<p className="text-sm text-muted">{c.received_on}</p>{c.note && <p className="text-sm">{c.note}</p>}</div>
          <strong className="num text-brand">+{rupees(c.amount)}</strong>
          <Button variant="ghost" disabled={busy} onClick={() => change(c.id)}>Remove</Button>
        </div>)}
    </Card>
  </div>;
}

// ---------------- Expenses ----------------
function ExpensesTab() {
  const { data: index } = useWrappedIndex();
  const { data: dash } = useDashboard();
  const { data: meta } = useMeta();
  const { openEdit, openAdd } = useAddExpense();
  const [monthIdx, setMonthIdx] = useState(0);
  const [category, setCategory] = useState<string | undefined>();
  const months = index?.months ?? [];
  const month = months[monthIdx];
  const { data, isLoading } = useExpenses({ from: month?.start, to: month?.end, category });
  const today = dash?.today ?? "";
  const cat = (k: string) => meta?.categories.find((c) => c.key === k);

  const groups = useMemo(() => {
    const out: { date: string; total: number; items: NonNullable<typeof data>["items"] }[] = [];
    for (const e of data?.items ?? []) {
      let g = out[out.length - 1];
      if (!g || g.date !== e.spent_on) {
        g = { date: e.spent_on, total: 0, items: [] };
        out.push(g);
      }
      g.items.push(e);
      g.total += toNum(e.amount);
    }
    return out;
  }, [data]);

  return (
    <div className="flex flex-col gap-4">
      {month && (
        <div className="flex items-center justify-between rounded-2xl bg-surface px-1 py-1">
          <button
            onClick={() => setMonthIdx((i) => Math.min(i + 1, months.length - 1))}
            disabled={monthIdx >= months.length - 1}
            className="grid h-11 w-11 place-items-center rounded-xl text-xl disabled:opacity-30"
            aria-label="Previous month"
          >
            ‹
          </button>
          <div className="text-center">
            <p className="font-semibold">{monthIdx === 0 ? "This month" : month.label}</p>
            <p className="text-xs text-faint">
              {shortDate(month.start)} – {shortDate(month.end)}
            </p>
          </div>
          <button
            onClick={() => setMonthIdx((i) => Math.max(i - 1, 0))}
            disabled={monthIdx === 0}
            className="grid h-11 w-11 place-items-center rounded-xl text-xl disabled:opacity-30"
            aria-label="Next month"
          >
            ›
          </button>
        </div>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        <Chip selected={!category} onClick={() => setCategory(undefined)} className="shrink-0">
          All
        </Chip>
        {meta?.categories.map((c) => (
          <Chip key={c.key} selected={category === c.key} onClick={() => setCategory(category === c.key ? undefined : c.key)} className="shrink-0">
            {c.emoji} {c.label}
          </Chip>
        ))}
      </div>

      {data && data.items.length > 0 && (
        <div className="flex items-baseline justify-between px-1">
          <span className="text-muted">{category ? cat(category)?.label : toNum(data.refunds_applied)>0 ? "Net spent" : "Total spent"}</span>
          <span className="num text-2xl font-bold">{rupees(data.total)}</span>
        </div>
      )}

      {data && toNum(data.refunds_applied)>0 && <p className="text-sm text-muted">After {rupees(data.refunds_applied)} in refunds. Purchases and category totals show original amounts.</p>}
      {isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : groups.length === 0 ? (
        <Card>
          <Empty
            emoji="🧾"
            title={category ? "Nothing in this category" : "No expenses here yet"}
            body="Tap + whenever you pay for something. Rent and mess fees are already counted from your profile."
            action={<Button variant="secondary" onClick={() => openAdd({ category })}>Add expense</Button>}
          />
        </Card>
      ) : (
        groups.map((g) => (
          <section key={g.date}>
            <div className="mb-1 flex justify-between px-1 text-sm">
              <h3 className="font-semibold text-muted">{friendlyDate(g.date, today)}</h3>
              <span className="num text-faint">{rupees(g.total)}</span>
            </div>
            <ul className="divide-y divide-line rounded-3xl bg-surface px-4">
              {g.items.map((e) => (
                <li key={e.id}>
                  <button onClick={() => openEdit(e)} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left active:opacity-70">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-surface-2 text-xl" aria-hidden>
                      {cat(e.category)?.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{e.note || cat(e.category)?.label}</span>
                      {e.note && <span className="text-sm text-faint">{cat(e.category)?.label}</span>}
                    </span>
                    <span className="num shrink-0 font-semibold">{rupees(e.amount)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

// ---------------- Plan: budget, limits, goals ----------------
function PlanTab({ openGoal }: { openGoal: boolean }) {
  const { data: b } = useQuery({ queryKey: keys.budget, queryFn: () => api<Budget & { limits: LimitRow[] }>("/budget/current") });
  const { data: goals, isLoading } = useGoals();
  const [goalSheet, setGoalSheet] = useState(openGoal);
  useEffect(() => { if (openGoal) setGoalSheet(true); }, [openGoal]);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [active, setActive] = useState<Goal | null>(null);
  const { data: meta } = useMeta();

  if (!b) return <Skeleton className="h-64" />;
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle action={<Link to="/settings" className="text-sm font-semibold text-brand">Edit</Link>}>This month's plan</CardTitle>
        <dl className="flex flex-col gap-2 text-[15px]">
          <Line k="Salary" v={rupees(b.salary)} />
          <Line k="Extra credits" v={`+ ${rupees(b.credits)}`} />
          {toNum(b.rent) > 0 && <Line k="Rent" v={`− ${rupees(b.rent)}`} muted />}
          {toNum(b.mess_cost) > 0 && <Line k="Mess" v={`− ${rupees(b.mess_cost)}`} muted />}
          {toNum(b.other_fixed) > 0 && <Line k="Other fixed" v={`− ${rupees(b.other_fixed)}`} muted />}
          <Line k="Reserved for savings" v={`− ${rupees(b.savings_reserved)}`} muted />
          {b.opening_mode && <Line k={b.opening_mode === "spent" ? "Spent before setup" : "Starting balance adjustment"}
            v={rupees(b.opening_adjustment)} />}
          <div className="border-t border-line" />
          <Line k="Free to spend" v={rupees(Math.max(toNum(b.spendable), 0))} strong />
          <Line k={toNum(b.refunds_applied)>0 ? "Net spent" : b.opening_mode ? "Logged expenses" : "Spent so far"} v={rupees(b.spent)} />
          {toNum(b.refunds_applied)>0 && <p className="text-xs text-muted">Includes {rupees(b.refunds_applied)} off spending from refunds.</p>}
          <Line k={toNum(b.money_left) < 0 ? "Over plan by" : "Left"} v={rupees(Math.abs(toNum(b.money_left)))} strong />
        </dl>
        <p className="mt-3 text-xs text-faint">
          Budget month: {shortDate(b.month_start)} – {shortDate(b.month_end)}. Rent and mess come from your profile, so don't log them as expenses.
        </p>
      </Card>

      <Card>
        <CardTitle
          action={
            <button onClick={() => setPlanOpen(true)} className="min-h-10 text-sm font-semibold text-brand">
              {toNum(b.daily_limit) > 0 || b.pockets.length ? "Edit" : "Set up"}
            </button>
          }
        >
          Daily plan
        </CardTitle>
        {toNum(b.daily_limit) === 0 && b.pockets.length === 0 ? (
          <p className="text-sm text-muted">
            Optional. Set your own daily limit, and daily pockets like ₹40 for snacks. A pocket starts full every day, and what you don't use never piles up for tomorrow.
          </p>
        ) : (
          <dl className="flex flex-col gap-2 text-[15px]">
            {toNum(b.daily_limit) > 0 && <Line k="Daily limit" v={rupees(b.daily_limit)} strong />}
            {b.pockets.map((p) => {
              const c = meta?.categories.find((x) => x.key === p.category);
              return <Line key={p.category} k={`${c?.emoji ?? ""} ${c?.label ?? p.category}`} v={`${rupees(p.daily_amount)} a day`} muted />;
            })}
            {toNum(b.daily_limit) > 0 && <Line k="Buffer at this pace" v={rupees(Math.floor(toNum(b.buffer)))} />}
          </dl>
        )}
      </Card>

      <Card>
        <CardTitle action={<button onClick={() => setLimitsOpen(true)} className="min-h-10 text-sm font-semibold text-brand">{b.limits.length ? "Edit" : "Set limits"}</button>}>
          Category limits
        </CardTitle>
        {b.limits.length === 0 ? (
          <p className="text-sm text-muted">Optional. Set a monthly cap for things like food delivery and we'll give you a gentle heads-up at 70% and 100%.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {b.limits.map((l) => {
              const c = meta?.categories.find((x) => x.key === l.category);
              return (
                <li key={l.category}>
                  <div className="mb-1.5 flex justify-between gap-3 text-[15px]">
                    <span className="min-w-0 truncate">
                      {c?.emoji} {c?.label}
                    </span>
                    <span className="num shrink-0 whitespace-nowrap text-muted">
                      <strong className="text-ink">{rupees(l.spent)}</strong> / {rupees(l.limit)}
                    </span>
                  </div>
                  <Progress value={l.pct} tone={l.pct >= 100 ? "bad" : l.pct >= 70 ? "warn" : "brand"} label={`${c?.label} limit used`} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardTitle action={<button onClick={() => setGoalSheet(true)} className="min-h-10 text-sm font-semibold text-brand">+ New goal</button>}>Savings goals</CardTitle>
        {isLoading ? (
          <Skeleton className="h-16" />
        ) : !goals?.length ? (
          <Empty emoji="🎯" title="Save for something you want" body="A new phone, a trip home, or an emergency fund. Watching it grow is the fun part." action={<Button variant="secondary" onClick={() => setGoalSheet(true)}>Create a goal</Button>} />
        ) : (
          <ul className="flex flex-col gap-2">
            {goals.map((g) => (
              <li key={g.id}>
                <button onClick={() => setActive(g)} className="w-full rounded-2xl border border-line bg-surface p-3.5 text-left active:bg-surface-2">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <span className="min-w-0 font-semibold">
                      <span aria-hidden>{g.emoji} </span>
                      {g.name} {g.completed && <span className="ml-1 rounded-full bg-good px-2 py-0.5 text-xs text-white">Done!</span>}
                    </span>
                    <span className="num shrink-0 text-sm text-muted">{g.pct}%</span>
                  </div>
                  <Progress value={g.pct} tone={g.completed ? "good" : "accent"} label={`${g.name} progress`} />
                  <p className="mt-2 text-sm text-muted">
                    {rupees(g.saved)} of {rupees(g.target_amount)}
                    {g.projected_date && !g.completed && ` · on pace for ${shortDate(g.projected_date)}`}
                    {g.on_track === false && " (a bit behind the due date)"}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <NewGoalSheet open={goalSheet} onClose={() => setGoalSheet(false)} />
      <GoalSheet goal={active} onClose={() => setActive(null)} />
      <LimitsSheet open={limitsOpen} onClose={() => setLimitsOpen(false)} />
      <DailyPlanSheet open={planOpen} onClose={() => setPlanOpen(false)} budget={b} />
    </div>
  );
}

function Line({ k, v, strong, muted }: { k: string; v: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "font-bold" : ""}`}>
      <dt className={muted ? "text-muted" : ""}>{k}</dt>
      <dd className={`num whitespace-nowrap ${muted ? "text-muted" : ""}`}>{v}</dd>
    </div>
  );
}

const GOAL_IDEAS = [
  { emoji: "🛟", name: "Emergency fund" },
  { emoji: "📱", name: "New phone" },
  { emoji: "🚆", name: "Trip home" },
  { emoji: "🏍️", name: "Bike" },
  { emoji: "💻", name: "Laptop" },
];

function NewGoalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🎯");
  const [target, setTarget] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refreshAll = useRefreshAll();
  const toast = useToast();

  useEffect(() => {
    if (open) {
      setName("");
      setEmoji("🎯");
      setTarget("");
      setDue("");
      setError("");
    }
  }, [open]);

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("/goals", { method: "POST", body: { name, emoji, target_amount: target, due_date: due || null } });
      await refreshAll();
      onClose();
      toast({ message: `${emoji} Goal created. Every rupee counts.` });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="New savings goal">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {GOAL_IDEAS.map((g) => (
            <Chip
              key={g.name}
              selected={name === g.name}
              onClick={() => {
                setName(g.name);
                setEmoji(g.emoji);
              }}
            >
              {g.emoji} {g.name}
            </Chip>
          ))}
        </div>
        <Field label="Goal name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Something you want" />
        <Field label="Target amount" prefix="₹" inputMode="decimal" value={target} onChange={(e) => setTarget(cleanAmountInput(e.target.value))} placeholder="15,000" />
        <Field label="By when? (optional)" type="date" min={new Date().toLocaleDateString("en-CA")} value={due} onChange={(e) => setDue(e.target.value)} />
        {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
        <Button big block loading={busy} disabled={!name.trim() || toNum(target) <= 0} onClick={save}>
          Create goal
        </Button>
      </div>
    </Sheet>
  );
}

function GoalSheet({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refreshAll = useRefreshAll();
  const toast = useToast();

  useEffect(() => {
    setAmount("");
    setError("");
  }, [goal?.id]);

  if (!goal) return null;

  async function contribute(sign: 1 | -1) {
    setBusy(true);
    setError("");
    try {
      const r = await api<Goal>(`/goals/${goal!.id}/contributions`, { method: "POST", body: { amount: String(sign * toNum(amount)) } });
      await refreshAll();
      onClose();
      if (r.just_completed) {
        celebrate();
        toast({ message: `🎉 You reached ${goal!.name}! Take a moment to enjoy that.`, duration: 5000 });
      } else {
        toast({ message: sign > 0 ? `Added ${rupees(amount)} to ${goal!.name}.` : `Took ${rupees(amount)} out of ${goal!.name}.` });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${goal!.name}"? Its history will be removed too.`)) return;
    try {
      await api(`/goals/${goal!.id}`, { method: "DELETE" });
      await refreshAll();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Sheet open={!!goal} onClose={onClose} title={`${goal.emoji} ${goal.name}`}>
      <div className="flex flex-col gap-4">
        <div className="rounded-3xl bg-surface p-4">
          <p className="num text-3xl font-extrabold">{rupees(goal.saved)}</p>
          <p className="mb-3 text-sm text-muted">saved of {rupees(goal.target_amount)}</p>
          <Progress value={goal.pct} tone={goal.completed ? "good" : "accent"} label="Goal progress" />
          <p className="mt-2 text-sm text-muted">
            {goal.completed
              ? "Goal reached. Well done!"
              : `${rupees(goal.remaining)} to go${goal.projected_date ? ` · on pace for ${shortDate(goal.projected_date)}` : ""}`}
          </p>
        </div>
        <Field label="Amount" prefix="₹" inputMode="decimal" value={amount} onChange={(e) => setAmount(cleanAmountInput(e.target.value))} placeholder="500" />
        {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
        <div className="flex gap-3">
          <Button variant="secondary" big className="shrink-0 whitespace-nowrap" disabled={toNum(amount) <= 0 || toNum(goal.saved) <= 0} loading={busy} onClick={() => contribute(-1)}>
            Take out
          </Button>
          <Button block big variant="accent" disabled={toNum(amount) <= 0} loading={busy} onClick={() => contribute(1)}>
            Add to goal
          </Button>
        </div>
        <p className="text-xs text-faint">Your savings target is already reserved. Saving more reduces what’s left to spend.</p>
        {goal.contributions.length > 0 && (
          <div>
            <p className="mb-1 text-sm font-medium text-muted">History</p>
            <ul className="divide-y divide-line rounded-2xl bg-surface px-4 text-sm">
              {goal.contributions.map((c) => (
                <li key={c.id} className="flex justify-between py-2.5">
                  <span className="text-muted">{shortDate(c.date)}</span>
                  <span className={`num font-semibold ${toNum(c.amount) < 0 ? "text-muted" : "text-good"}`}>
                    {toNum(c.amount) < 0 ? "−" : "+"}
                    {rupees(Math.abs(toNum(c.amount)))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <button onClick={remove} className="min-h-11 text-sm font-semibold text-bad">
          Delete goal
        </button>
      </div>
    </Sheet>
  );
}

function LimitsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: meta } = useMeta();
  const { data } = useQuery({
    queryKey: keys.limits,
    queryFn: () => api<{ limits: Record<string, string>; suggested: Record<string, string> }>("/budget/limits"),
    enabled: open,
  });
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const refreshAll = useRefreshAll();
  const toast = useToast();

  useEffect(() => {
    if (data) setValues(Object.fromEntries(Object.entries(data.limits).map(([k, v]) => [k, String(toNum(v))])));
  }, [data]);

  async function save() {
    setBusy(true);
    try {
      const limits = Object.fromEntries((meta?.categories ?? []).map((c) => [c.key, values[c.key] || "0"]));
      await api("/budget/limits", { method: "PUT", body: { limits } });
      await refreshAll();
      onClose();
      toast({ message: "Limits saved." });
    } catch (e) {
      toast({ message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Category limits">
      <p className="mb-4 text-sm text-muted">Leave empty for no limit. Suggestions are based on your free-to-spend money.</p>
      <ul className="flex flex-col gap-3">
        {(meta?.categories ?? [])
          .filter((c) => c.key !== "money_home")
          .map((c) => {
            const sug = data?.suggested[c.key];
            return (
              <li key={c.key} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 text-[15px] leading-snug">
                  {c.emoji} {c.label}
                </span>
                <div className="flex min-h-12 w-32 shrink-0 items-center rounded-2xl border border-line bg-surface px-3">
                  <span className="text-muted">₹</span>
                  <input
                    aria-label={`${c.label} monthly limit`}
                    inputMode="decimal"
                    value={values[c.key] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [c.key]: cleanAmountInput(e.target.value) }))}
                    placeholder={sug && toNum(sug) > 0 ? String(toNum(sug)) : "No limit"}
                    className="num w-full bg-transparent px-1 outline-none placeholder:text-faint"
                  />
                </div>
                {/* Fixed-width slot so every input lines up, with or without a suggestion. */}
                <span className="w-9 shrink-0">
                  {sug && toNum(sug) > 0 && !values[c.key] && (
                    <button onClick={() => setValues((v) => ({ ...v, [c.key]: String(toNum(sug)) }))} className="min-h-10 w-full text-xs font-semibold text-brand">
                      Use
                    </button>
                  )}
                </span>
              </li>
            );
          })}
      </ul>
      <Button big block className="mt-5" loading={busy} onClick={save}>
        Save limits
      </Button>
    </Sheet>
  );
}

const MAX_POCKETS = 6;

function DailyPlanSheet({ open, onClose, budget }: { open: boolean; onClose: () => void; budget: Budget }) {
  const { data: meta } = useMeta();
  const { data } = useQuery({ queryKey: keys.dailyPlan, queryFn: () => api<DailyPlan>("/budget/daily-plan"), enabled: open });
  const [limit, setLimit] = useState("");
  const [rows, setRows] = useState<{ category: string; amount: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refreshAll = useRefreshAll();
  const toast = useToast();

  useEffect(() => {
    if (open && data) {
      setLimit(toNum(data.daily_limit) > 0 ? String(toNum(data.daily_limit)) : "");
      setRows(data.pockets.map((p) => ({ category: p.category, amount: String(toNum(p.daily_amount)) })));
      setError("");
    }
  }, [open, data]);

  const cats = (meta?.categories ?? []).filter((c) => c.key !== "money_home");
  const used = new Set(rows.map((r) => r.category));
  const limitNum = toNum(limit);
  const pocketSum = rows.reduce((t, r) => t + toNum(r.amount), 0);
  const spendable = Math.max(toNum(budget.spendable), 0);
  const monthAtLimit = limitNum * budget.days_total;
  const tooMuch = limitNum > 0 && pocketSum > limitNum;
  const incomplete = rows.some((r) => toNum(r.amount) <= 0);

  function addRow() {
    const next = cats.find((c) => !used.has(c.key) && c.key === "snacks") ?? cats.find((c) => !used.has(c.key));
    if (next) setRows((r) => [...r, { category: next.key, amount: next.key === "snacks" ? "40" : "" }]);
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("/budget/daily-plan", {
        method: "PUT",
        body: { daily_limit: limit || "0", pockets: rows.map((r) => ({ category: r.category, daily_amount: r.amount })) },
      });
      await refreshAll();
      onClose();
      toast({ message: "Daily plan saved." });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const limitHint =
    limitNum <= 0
      ? `Without a limit, your daily share comes from what's left this month (${rupees(Math.floor(toNum(budget.auto_allowance)))} today).`
      : monthAtLimit > spendable
        ? `${rupees(limitNum)} × ${budget.days_total} days is more than your ${rupees(spendable)} free money, so some days you'll see the lower amount the month allows.`
        : `${rupees(limitNum)} × ${budget.days_total} days = ${rupees(monthAtLimit)} of your ${rupees(spendable)} free money. Whatever you don't use stays as a buffer.`;

  return (
    <Sheet open={open} onClose={onClose} title="Daily plan">
      <div className="flex flex-col gap-5">
        <Field
          label="Daily limit (optional)"
          prefix="₹"
          inputMode="decimal"
          value={limit}
          onChange={(e) => setLimit(cleanAmountInput(e.target.value))}
          placeholder="No limit"
          hint={limitHint}
        />

        <div>
          <p className="mb-1 text-sm font-medium text-muted">Daily pockets</p>
          <p className="mb-3 text-sm text-faint">
            A set amount for one kind of spending, like ₹40 for snacks. It starts full every day; unused money doesn't carry over.
          </p>
          <ul className="flex flex-col gap-2">
            {rows.map((r, i) => (
              <li key={i} className="flex items-center gap-2">
                <select
                  aria-label="Pocket category"
                  value={r.category}
                  onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))}
                  className="min-h-12 min-w-0 flex-1 rounded-2xl border border-line bg-surface px-3 text-[15px] text-ink"
                >
                  {cats
                    .filter((c) => c.key === r.category || !used.has(c.key))
                    .map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.emoji} {c.label}
                      </option>
                    ))}
                </select>
                <div className="flex min-h-12 w-28 shrink-0 items-center rounded-2xl border border-line bg-surface px-3">
                  <span className="text-muted">₹</span>
                  <input
                    aria-label="Amount per day"
                    inputMode="decimal"
                    value={r.amount}
                    onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, amount: cleanAmountInput(e.target.value) } : x)))}
                    placeholder="40"
                    className="num w-full bg-transparent px-1 outline-none placeholder:text-faint"
                  />
                </div>
                <button
                  onClick={() => setRows((all) => all.filter((_, j) => j !== i))}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg text-muted active:bg-surface-2"
                  aria-label="Remove pocket"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          {rows.length < MAX_POCKETS && (
            <button onClick={addRow} className="mt-2 min-h-11 text-sm font-semibold text-brand">
              + Add a pocket
            </button>
          )}
          {tooMuch && (
            <p className="mt-2 text-sm text-bad">
              Your pockets add up to {rupees(pocketSum)}, more than your {rupees(limitNum)} daily limit.
            </p>
          )}
        </div>

        {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
        <Button big block loading={busy} disabled={tooMuch || incomplete} onClick={save}>
          Save daily plan
        </Button>
      </div>
    </Sheet>
  );
}
