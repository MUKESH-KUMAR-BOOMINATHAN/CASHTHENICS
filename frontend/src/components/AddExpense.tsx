import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage, NetworkError } from "../lib/api";
import { addDays, cleanAmountInput, isoDate, rupees, toNum } from "../lib/format";
import { success, tap } from "../lib/haptics";
import { enqueue, newClientId } from "../lib/offline";
import { keys, recentCategories, rememberCategory, useMeta, useRefreshAll } from "../lib/queries";
import type { Budget, Dashboard, Expense } from "../lib/types";
import { Button, Chip, Sheet } from "./ui";
import { useToast } from "./Toast";

interface Ctx {
  openAdd: (preset?: AddPreset) => void;
  openEdit: (e: Expense) => void;
}

/** Prefill for the add sheet. Nothing is saved until the user taps Save. */
export interface AddPreset {
  category?: string;
  amount?: string;
  note?: string;
}

const AddCtx = createContext<Ctx>({ openAdd: () => {}, openEdit: () => {} });
export const useAddExpense = () => useContext(AddCtx);

export function AddExpenseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; editing?: Expense; preset?: AddPreset; key: number }>({
    open: false,
    key: 0,
  });
  const ctx = useMemo<Ctx>(
    () => ({
      openAdd: (preset) => setState((s) => ({ open: true, preset, key: s.key + 1 })),
      openEdit: (e) => setState((s) => ({ open: true, editing: e, key: s.key + 1 })),
    }),
    [],
  );
  return (
    <AddCtx.Provider value={ctx}>
      {children}
      <Sheet
        open={state.open}
        onClose={() => setState((s) => ({ ...s, open: false }))}
        title={state.editing ? "Edit expense" : "Add expense"}
      >
        <ExpenseForm
          key={state.key}
          editing={state.editing}
          preset={state.preset}
          onDone={() => setState((s) => ({ ...s, open: false }))}
        />
      </Sheet>
    </AddCtx.Provider>
  );
}

const QUICK = [20, 50, 100, 200, 500];

function ExpenseForm({ editing, preset, onDone }: { editing?: Expense; preset?: AddPreset; onDone: () => void }) {
  const { data: meta } = useMeta();
  const qc = useQueryClient();
  const refreshAll = useRefreshAll();
  const toast = useToast();
  const dash = qc.getQueryData<Dashboard>(keys.dashboard);
  const today = dash?.today ?? isoDate(new Date());

  const [amount, setAmount] = useState(editing ? String(toNum(editing.amount)) : preset?.amount ?? "");
  const [category, setCategory] = useState(
    editing?.category ?? preset?.category ?? recentCategories()[0] ?? dash?.last_category ?? "",
  );
  const [date, setDate] = useState(editing?.spent_on ?? today);
  const [note, setNote] = useState(editing?.note ?? preset?.note ?? "");
  const [showNote, setShowNote] = useState(!!(editing?.note ?? preset?.note));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const clientId = useRef(newClientId()); // same id for every retry of this one expense
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Focus after the sheet animation so Android opens the number keypad reliably.
    const t = window.setTimeout(() => amountRef.current?.focus(), 240);
    return () => window.clearTimeout(t);
  }, []);

  const cats = useMemo(() => {
    const all = meta?.categories ?? [];
    const order = recentCategories();
    return [...all].sort((a, b) => {
      const ia = order.indexOf(a.key);
      const ib = order.indexOf(b.key);
      if (a.key === "other") return 1;
      if (b.key === "other") return -1;
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [meta]);

  const value = toNum(amount);
  const valid = value > 0 && !!category;

  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    setError("");
    const body = { amount: amount, category, note: note.trim(), spent_on: date };
    try {
      if (editing) {
        await api(`/expenses/${editing.id}`, { method: "PATCH", body });
      } else {
        await api("/expenses", { method: "POST", body: { ...body, client_id: clientId.current } });
      }
      rememberCategory(category);
      success();
      onDone();
      await refreshAll();
      if (!editing) {
        const b = await api<Budget>("/budget/current").catch(() => null);
        const label = meta?.categories.find((c) => c.key === category)?.label ?? "";
        toast({
          message:
            b && date === today && b.state !== "no_room"
              ? toNum(b.left_today) >= 0
                ? `Saved ${rupees(amount)} ${label.toLowerCase()}. ${rupees(b.left_today)} left for today.`
                : `Saved ${rupees(amount)}. Today's a bit over plan — that's okay, tomorrow resets.`
              : `Saved ${rupees(amount)} ${label.toLowerCase()}.`,
        });
      } else {
        toast({ message: "Changes saved." });
      }
    } catch (e) {
      if (e instanceof NetworkError && !editing) {
        enqueue({ client_id: clientId.current, amount, category, note: note.trim(), spent_on: date, queued_at: Date.now() });
        rememberCategory(category);
        success();
        onDone();
        toast({ message: "Saved on your phone. It'll sync when you're back online." });
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!editing) return;
    setSaving(true);
    try {
      await api(`/expenses/${editing.id}`, { method: "DELETE" });
      onDone();
      await refreshAll();
      toast({
        message: `Deleted ${rupees(editing.amount)}.`,
        duration: 5000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await api(`/expenses/${editing.id}/restore`, { method: "POST" });
              await refreshAll();
              toast({ message: "Restored." });
            } catch (e) {
              toast({ message: errorMessage(e) });
            }
          },
        },
      });
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-col gap-5"
    >
      {/* Amount */}
      <div className="flex flex-col items-center pt-1">
        <label htmlFor="amount" className="sr-only">
          Amount in rupees
        </label>
        <div className="flex items-baseline justify-center">
          <span className={`text-4xl font-bold ${amount ? "text-ink" : "text-faint"}`}>₹</span>
          <input
            id="amount"
            ref={amountRef}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(cleanAmountInput(e.target.value))}
            className="num max-w-[calc(100vw-7rem)] bg-transparent text-center text-5xl font-bold tracking-tight text-ink caret-brand outline-none placeholder:text-faint focus-visible:outline-none"
            style={{ width: `${Math.max(2, amount.length + 1)}ch` }}
          />
        </div>
        <div className="mt-3 grid w-full max-w-sm grid-cols-5 gap-1.5">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                tap();
                setAmount(String(Math.round((value + q) * 100) / 100));
              }}
              className="min-h-10 rounded-full bg-surface-2 px-1 text-sm font-semibold text-muted active:bg-line"
            >
              +{q}
            </button>
          ))}
        </div>
      </div>

      {/* Category */}
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Category</legend>
        <div className="grid grid-cols-4 gap-2">
          {cats.map((c) => {
            const on = c.key === category;
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  tap();
                  setCategory(c.key);
                }}
                className={`flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border px-1 text-center transition ${
                  on ? "border-brand bg-brand-soft" : "border-transparent bg-surface active:bg-surface-2"
                }`}
              >
                <span className="text-2xl leading-none" aria-hidden>
                  {c.emoji}
                </span>
                <span className={`text-[11.5px] leading-tight ${on ? "font-semibold text-ink" : "text-muted"}`}>{c.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Date */}
      <div>
        <p className="mb-2 text-sm font-medium text-muted">When</p>
        <div className="flex flex-wrap items-center gap-2">
          <Chip selected={date === today} onClick={() => setDate(today)}>
            Today
          </Chip>
          <Chip selected={date === addDays(today, -1)} onClick={() => setDate(addDays(today, -1))}>
            Yesterday
          </Chip>
          <label className={`relative inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium ${
            date !== today && date !== addDays(today, -1) ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface"
          }`}>
            {date !== today && date !== addDays(today, -1) ? date.split("-").reverse().slice(0, 2).join("/") : "Pick a date"}
            <input
              type="date"
              aria-label="Pick a date"
              max={today}
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="absolute inset-0 opacity-0"
            />
          </label>
        </div>
      </div>

      {/* Note */}
      {showNote ? (
        <div>
          <label htmlFor="note" className="mb-1.5 block text-sm font-medium text-muted">
            Note <span className="text-faint">(optional)</span>
          </label>
          <input
            id="note"
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Biryani with roommates"
            className="min-h-12 w-full rounded-2xl border border-line bg-surface px-4 outline-none focus:border-brand"
          />
        </div>
      ) : (
        <button type="button" onClick={() => setShowNote(true)} className="-mt-2 self-start text-sm font-semibold text-brand">
          + Add a note
        </button>
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          {error}
        </p>
      )}

      {/* Pinned to the bottom of the sheet: on short screens (Chrome's bars showing, or the keyboard open)
          Save stayed below the visible area, so it looked like there was no way to add. */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-6 flex gap-3 border-t border-line bg-bg px-5 pb-4 pt-3">
        {editing && (
          <Button type="button" variant="danger" onClick={remove} disabled={saving} aria-label="Delete expense">
            Delete
          </Button>
        )}
        <Button type="submit" big block disabled={!valid} loading={saving}>
          {editing ? "Save changes" : valid ? `Save ${rupees(amount)}` : "Enter an amount"}
        </Button>
      </div>
    </form>
  );
}
