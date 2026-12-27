import { useMemo, useRef, useState } from "react";
import { errorMessage } from "../lib/api";
import { addExpense, savedMessage } from "../lib/expenses";
import { cleanAmountInput, rupees, toNum } from "../lib/format";
import { success, tap } from "../lib/haptics";
import { newClientId } from "../lib/offline";
import { recentCategories, useMeta, useRefreshAll } from "../lib/queries";
import { useAddExpense } from "./AddExpense";
import { useToast } from "./Toast";
import { Card, CardTitle } from "./ui";

/**
 * "Add expense" right on Home, like Today's habits: type an amount, tap a category, Save.
 * No sheet or wheel for the everyday case (founder request, 27 Dec 2026). Date and note live
 * behind "More options", which opens the full sheet with what was typed here.
 */
export function QuickExpense({ today, spentToday }: { today: string; spentToday: string }) {
  const { data: meta } = useMeta();
  const { openAdd } = useAddExpense();
  const refreshAll = useRefreshAll();
  const toast = useToast();
  const cats = useMemo(() => {
    const all = (meta?.categories ?? []).filter((c) => c.key !== "other");
    const order = recentCategories();
    const rank = (k: string) => (order.indexOf(k) === -1 ? 99 : order.indexOf(k));
    return [...all].sort((a, b) => rank(a.key) - rank(b.key));
  }, [meta]);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(() => recentCategories()[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clientId = useRef(newClientId()); // one id per expense, reused if Save is retried
  const chosen = category || cats[0]?.key || "";
  const valid = toNum(amount) > 0 && !!chosen;

  async function save() {
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await addExpense({ amount, category: chosen, note: "", spent_on: today }, clientId.current);
      success();
      const label = meta?.categories.find((c) => c.key === chosen)?.label ?? "";
      const saved = amount;
      setAmount("");
      clientId.current = newClientId(); // the next expense is a new one
      if (result === "saved") await refreshAll();
      toast({ message: await savedMessage(result, saved, label, today, today) });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card aria-label="Add expense">
      <CardTitle action={<span className="text-sm text-muted">Today {rupees(spentToday)}</span>}>Add expense</CardTitle>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex flex-col gap-3"
      >
        <div className="flex items-center gap-2">
          <label className="flex min-h-13 min-w-0 flex-1 items-center gap-1 rounded-2xl border border-line bg-surface-2 px-4 focus-within:border-brand">
            <span className={`text-xl font-bold ${amount ? "text-ink" : "text-faint"}`}>₹</span>
            <input
              aria-label="Amount"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(cleanAmountInput(e.target.value))}
              className="num min-w-0 flex-1 bg-transparent py-3 text-xl font-bold outline-none placeholder:text-faint"
            />
          </label>
          <button
            type="submit"
            disabled={!valid || busy}
            className="min-h-13 shrink-0 rounded-2xl bg-brand px-5 font-semibold text-brand-ink disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
        <div role="radiogroup" aria-label="Category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {cats.map((c) => {
            const on = c.key === chosen;
            return (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  tap();
                  setCategory(c.key);
                }}
                className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm ${
                  on ? "border-brand bg-brand-soft font-semibold" : "border-line bg-surface text-muted"
                }`}
              >
                <span aria-hidden>{c.emoji}</span>
                {c.label}
              </button>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <button
          type="button"
          className="-mt-1 self-start text-sm font-semibold text-brand"
          onClick={() => openAdd({ amount: amount || undefined, category: chosen || undefined })}
        >
          Another day or a note? More options
        </button>
      </form>
    </Card>
  );
}
