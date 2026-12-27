import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { parseISO, weekdayLetter } from "../lib/format";
import { useHabits, useMeta, useRefreshAll } from "../lib/queries";
import type { Habit, HabitPreset } from "../lib/types";
import { HabitRow } from "../components/HabitRow";
import { useToast } from "../components/Toast";
import { Button, Card, CardTitle, Chip, Empty, Field, PageHeader, Segmented, Sheet, Skeleton } from "../components/ui";

const ICONS = ["✅", "💧", "😴", "💪", "🥗", "👟", "📚", "🧘", "🚭", "🌅", "🍎", "📵", "🧹", "🙏"];

export default function Habits() {
  const { data, isLoading } = useHabits();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(params.get("add") === "1");
  const [editing, setEditing] = useState<Habit | null>(null);
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    if (params.get("add") === "1") {
      setAdding(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  if (isLoading || !data) {
    return (
      <div className="px-4 pt-8">
        <Skeleton className="mb-4 h-10 w-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const today = data.today;
  const selected = day ?? today;
  const days = data.habits[0]?.last7.map((d) => d.date) ?? [];

  return (
    <div>
      <PageHeader
        title="Habits"
        subtitle={
          data.habits.length
            ? data.weekly_score !== null
              ? `This week: ${data.weekly_score}% of targets met`
              : "Your first week starts today"
            : "Small routines, every day"
        }
        action={
          <Button variant="secondary" onClick={() => setAdding(true)} aria-label="Add habit">
            + Add
          </Button>
        }
      />
      <div className="flex flex-col gap-4 px-4">
        {data.habits.length === 0 ? (
          <Card>
            <Empty
              emoji="🌱"
              title="Pick one or two habits to start"
              body="Three is a great number. Checking in takes less than 30 seconds a day."
              action={<Button onClick={() => setAdding(true)}>Choose habits</Button>}
            />
          </Card>
        ) : (
          <>
            {days.length > 0 && (
              <div className="grid grid-cols-7 gap-1.5" role="tablist" aria-label="Choose a day">
                {days.map((d) => {
                  const on = d === selected;
                  return (
                    <button
                      key={d}
                      role="tab"
                      aria-selected={on}
                      onClick={() => setDay(d)}
                      className={`flex min-h-14 flex-col items-center justify-center rounded-2xl text-xs ${
                        on ? "bg-brand text-brand-ink" : "bg-surface text-muted"
                      }`}
                    >
                      <span>{d === today ? "Today" : weekdayLetter(d)}</span>
                      <span className="text-base font-bold">{parseISO(d).getDate()}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {selected !== today && (
              <p className="rounded-2xl bg-accent-soft px-4 py-2.5 text-sm">
                Editing {parseISO(selected).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })}. Forgot to tap? No problem.
              </p>
            )}
            <Card className="!py-1">
              <ul className="divide-y divide-line">
                {data.habits.map((h) => (
                  <li key={h.id} className="flex items-center gap-1">
                    <div className="min-w-0 flex-1">
                      <HabitRow habit={h} day={selected} />
                    </div>
                    <button onClick={() => setEditing(h)} aria-label={`Edit ${h.name}`} className="-mr-2 grid h-11 w-9 shrink-0 place-items-center rounded-xl text-faint active:bg-surface-2">
                      ⋮
                    </button>
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <CardTitle>Last 7 days</CardTitle>
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="sr-only">Habit</th>
                    {days.map((d) => (
                      <th key={d} className="pb-2 text-center text-xs font-medium text-faint">
                        {weekdayLetter(d)}
                      </th>
                    ))}
                    <th className="pb-2 text-right text-xs font-medium text-faint">Best</th>
                  </tr>
                </thead>
                <tbody>
                  {data.habits.map((h) => (
                    <tr key={h.id}>
                      <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                        <span aria-hidden>{h.icon}</span>
                        <span className="sr-only">{h.name}</span>
                      </th>
                      {h.last7.map((d) => (
                        <td key={d.date} className="py-1.5 text-center">
                          <span
                            className={`mx-auto block h-6 w-6 rounded-lg ${
                              !d.active ? "bg-transparent" : d.done ? "bg-brand" : (d.value ?? 0) > 0 ? "bg-[var(--bar-muted)]" : "bg-surface-2"
                            }`}
                            title={`${d.date}: ${d.done ? "done" : (d.value ?? 0) > 0 ? "partly" : "not done"}`}
                            aria-label={`${d.date}: ${d.done ? "done" : (d.value ?? 0) > 0 ? "partly done" : "not done"}`}
                          />
                        </td>
                      ))}
                      <td className="num py-1.5 text-right text-muted">{h.longest_streak}d</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 flex gap-4 text-xs text-faint">
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-brand" />Done</span>
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[var(--bar-muted)]" />Partly</span>
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-surface-2" />Not done</span>
              </p>
            </Card>

            {data.habits.length > (data.soft_cap ?? 5) && (
              <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted">
                You're tracking {data.habits.length} habits. If it starts to feel like homework, archiving one or two keeps the rest going strong.
              </p>
            )}
          </>
        )}
        <p className="px-1 text-xs text-faint">You set your own targets. Cashthenics is for everyday wellbeing, not medical advice.</p>
      </div>

      <AddHabitSheet open={adding} onClose={() => setAdding(false)} existing={data.habits.map((h) => h.name.toLowerCase())} />
      <EditHabitSheet habit={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function AddHabitSheet({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: string[] }) {
  const { data: meta } = useMeta();
  const refreshAll = useRefreshAll();
  const toast = useToast();
  const [mode, setMode] = useState<"presets" | "custom">("presets");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"bool" | "number">("bool");
  const [target, setTarget] = useState("1");
  const [unit, setUnit] = useState("");
  const [icon, setIcon] = useState("✅");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode("presets");
      setName("");
      setKind("bool");
      setTarget("1");
      setUnit("");
      setIcon("✅");
    }
  }, [open]);

  async function create(body: HabitPreset | { name: string; kind: "bool" | "number"; target: number; unit: string; icon: string }) {
    setBusy(body.name);
    try {
      const r = await api<{ over_soft_cap: boolean }>("/habits", { method: "POST", body });
      await refreshAll();
      toast({
        message: r.over_soft_cap ? `${body.icon} Added. That's quite a few — start small and grow.` : `${body.icon} ${body.name} added. Check in today to start a streak!`,
      });
      if (mode === "custom") onClose();
    } catch (e) {
      toast({ message: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  }

  const presets = (meta?.habit_presets ?? []).filter((p) => !existing.includes(p.name.toLowerCase()));

  return (
    <Sheet open={open} onClose={onClose} title="Add a habit">
      <Segmented
        label="Habit type"
        value={mode}
        onChange={setMode}
        options={[
          { value: "presets", label: "Popular" },
          { value: "custom", label: "My own" },
        ]}
      />
      {mode === "presets" ? (
        <div className="mt-4 flex flex-col gap-2">
          {presets.length === 0 && <p className="py-4 text-center text-muted">You've added all the popular ones. Try making your own!</p>}
          {presets.map((p) => (
            <div key={p.name} className="flex items-center gap-3 rounded-2xl bg-surface p-3">
              <span className="text-2xl" aria-hidden>
                {p.icon}
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{p.name}</span>
                <span className="text-sm text-muted">{p.kind === "number" ? `${p.target.toLocaleString("en-IN")} ${p.unit} a day` : "Once a day"}</span>
              </span>
              <Button variant="secondary" loading={busy === p.name} onClick={() => create(p)}>
                Add
              </Button>
            </div>
          ))}
          <Button block variant="ghost" className="mt-2" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <Field label="Habit name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Read 10 pages" />
          <div>
            <p className="mb-2 text-sm font-medium text-muted">How do you track it?</p>
            <div className="flex gap-2">
              <Chip selected={kind === "bool"} onClick={() => setKind("bool")}>
                Done / not done
              </Chip>
              <Chip
                selected={kind === "number"}
                onClick={() => {
                  setKind("number");
                  if (target === "1") setTarget("");
                }}
              >
                A number
              </Chip>
            </div>
          </div>
          {kind === "number" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Daily target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.]/g, ""))} placeholder="10" />
              <Field label="Unit" value={unit} maxLength={16} onChange={(e) => setUnit(e.target.value)} placeholder="pages" />
            </div>
          )}
          <div>
            <p className="mb-2 text-sm font-medium text-muted">Icon</p>
            <div className="flex flex-wrap gap-2">
              {ICONS.map((i) => (
                <button
                  key={i}
                  onClick={() => setIcon(i)}
                  aria-pressed={icon === i}
                  aria-label={`Icon ${i}`}
                  className={`grid h-11 w-11 place-items-center rounded-xl text-xl ${icon === i ? "bg-brand-soft ring-2 ring-brand" : "bg-surface"}`}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>
          <Button
            big
            block
            loading={!!busy}
            disabled={!name.trim() || (kind === "number" && !(Number(target) > 0))}
            onClick={() => create({ name: name.trim(), kind, target: kind === "bool" ? 1 : Number(target), unit: unit.trim(), icon })}
          >
            Add habit
          </Button>
        </div>
      )}
    </Sheet>
  );
}

function EditHabitSheet({ habit, onClose }: { habit: Habit | null; onClose: () => void }) {
  const refreshAll = useRefreshAll();
  const toast = useToast();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (habit) {
      setName(habit.name);
      setTarget(String(habit.target));
    }
  }, [habit]);

  if (!habit) return null;

  async function run(fn: () => Promise<unknown>, msg: string) {
    setBusy(true);
    try {
      await fn();
      await refreshAll();
      onClose();
      toast({ message: msg });
    } catch (e) {
      toast({ message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={!!habit} onClose={onClose} title={`${habit.icon} ${habit.name}`}>
      <div className="flex flex-col gap-4">
        <Field label="Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        {habit.kind === "number" && (
          <Field
            label={`Daily target (${habit.unit || "count"})`}
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value.replace(/[^\d.]/g, ""))}
            hint="A new target applies from today. Past days keep the target they had."
          />
        )}
        <Button
          big
          block
          loading={busy}
          disabled={!name.trim() || (habit.kind === "number" && !(Number(target) > 0))}
          onClick={() =>
            run(
              () => api(`/habits/${habit.id}`, { method: "PATCH", body: { name: name.trim(), ...(habit.kind === "number" ? { target: Number(target) } : {}) } }),
              "Habit updated.",
            )
          }
        >
          Save
        </Button>
        <div className="rounded-2xl bg-surface p-4 text-sm text-muted">
          <p className="mb-3">
            <strong className="text-ink">Archive</strong> hides it from your daily list but keeps its history in your charts and Wrapped.
          </p>
          <Button variant="secondary" block onClick={() => run(() => api(`/habits/${habit.id}/archive`, { method: "POST" }), `${habit.name} archived.`)}>
            Archive habit
          </Button>
        </div>
        <button
          onClick={() => {
            if (confirm(`Delete "${habit.name}" and all its check-ins? This can't be undone. Archiving keeps the history.`))
              run(() => api(`/habits/${habit.id}`, { method: "DELETE" }), "Habit deleted.");
          }}
          className="min-h-11 text-sm font-semibold text-bad"
        >
          Delete permanently
        </button>
      </div>
    </Sheet>
  );
}
