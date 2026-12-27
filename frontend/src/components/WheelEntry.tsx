import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage, NetworkError } from "../lib/api";
import { enqueue } from "../lib/offline";
import { useRefreshAll } from "../lib/queries";
import { cleanAmountInput, rupees, toNum } from "../lib/format";
import type { Group, Item } from "../lib/wheel";
import { useToast } from "./Toast";
import { Button } from "./ui";

export type Draft = { amount: string; note: string; day: string; client: string };

export function WheelEntry({
  group,
  items,
  initial,
  today,
  close,
  back,
  savingRef,
  draft,
  remember,
}: {
  draft: Draft;
  remember: (data: Draft) => void;
  back: () => void;
  savingRef: { current: boolean };
  group: Group;
  items: Item[];
  initial: string;
  today: string;
  close: () => void;
}) {
  const [key, setKey] = useState(initial);
  const [amount, setAmount] = useState(draft.amount);
  const [note, setNote] = useState(draft.note);
  const [writing, setWriting] = useState(false);
  const [day, setDay] = useState(draft.day);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const client = draft.client;
  useEffect(() => {
    remember({ amount, note, day, client });
  }, [amount, note, day, client, remember]);
  const refresh = useRefreshAll(),
    toast = useToast(),
    qc = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = group === "Savings",
    credit = group === "Credit";
  const item = items.find((i) => i.key === key);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = old;
    };
  }, []);
  function input(v: string) {
    setError("");
    setAmount(cleanAmountInput(v.startsWith(".") ? "0" + v : v));
  }
  async function submit() {
    if (!item || savingRef.current || !day || toNum(amount) <= 0) return;
    savingRef.current = true;
    setBusy(true);
    setError("");
    const base = { amount, client_id: client };
    const expense = { ...base, category: key, spent_on: day, note: note.trim() };
    try {
      if (saving) await api("/goals/" + key + "/contributions", { method: "POST", body: base });
      else if (credit)
        await api("/credits", {
          method: "POST",
          body: { ...base, kind: key, received_on: day, note: note.trim() },
        });
      else await api("/expenses", { method: "POST", body: expense });
      if (credit) void qc.invalidateQueries({ queryKey: ["credits"] });
      void refresh();
      close();
      toast({ message: item.label + " · " + rupees(amount) + " saved." });
    } catch (e) {
      if (group === "Expense" && e instanceof NetworkError) {
        enqueue({ ...expense, queued_at: Date.now() });
        close();
        toast({ message: "Saved on this phone. Will sync when online." });
      } else {
        setError(errorMessage(e));
        setBusy(false);
      }
    } finally {
      savingRef.current = false;
    }
  }
  const [whole, part] = amount.split(".");
  const title = saving ? "Add to savings" : "Add " + group.toLowerCase();
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) back();
      }}
      className="fixed inset-0 m-auto h-dvh max-h-none w-full max-w-md bg-bg text-ink backdrop:bg-black/50"
    >
      <div className="safe-top safe-bottom flex min-h-full flex-col px-5">
        <div className="flex gap-3 items-center py-3">
          <button
            className="min-h-11 text-sm font-semibold text-brand"
            disabled={busy}
            aria-label="Back"
            onClick={back}
          >
            ← Back
          </button>
          <h2 className="flex-1 text-center text-lg font-bold">{title}</h2>
          <button
            className="min-h-11 text-sm font-semibold text-muted"
            disabled={busy}
            aria-label="Cancel"
            onClick={close}
          >
            Cancel
          </button>
        </div>
        <fieldset disabled={busy} className="min-w-0">
          <div className="flex min-h-[calc(100dvh-68px-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col gap-[clamp(6px,1.5dvh,12px)] pb-4">
            <select
              aria-label={saving ? "Savings goal" : credit ? "Credit source" : "Expense category"}
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                setError("");
              }}
              className="mx-auto block max-w-full bg-brand-soft text-brand font-semibold px-4 py-3 rounded-full"
            >
              <option value="" disabled>
                Choose {saving ? "goal" : credit ? "source" : "category"}
              </option>
              {items.map((i) => (
                <option value={i.key} key={i.key}>
                  {i.icon} {i.label}
                </option>
              ))}
            </select>
            <div className="flex-1 grid place-items-center min-h-12">
              <output
                aria-label="Amount"
                className={
                  "num font-extrabold tracking-tight " +
                  (amount.length > 7 ? "text-3xl" : "text-5xl") +
                  (credit ? " text-brand" : "")
                }
              >
                {credit ? "+" : ""}
                {rupees(whole)}
                {part === undefined ? "" : "." + part}
              </output>
            </div>
            {!saving && (
              <div className="flex gap-2 justify-center">
                <label className="relative rounded-full bg-surface-2 px-4 py-3 font-semibold text-sm">
                  {day === today ? "Today" : day || "Pick date"}
                  <input
                    aria-label="Date"
                    type="date"
                    className="absolute inset-0 w-full opacity-0"
                    max={today}
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                  />
                </label>
                <button
                  className="rounded-full bg-surface-2 px-4 py-3 font-semibold text-sm"
                  onClick={() => setWriting(!writing)}
                >
                  {writing ? "Done" : note ? "Edit note" : "Add note"}
                </button>
              </div>
            )}
            {writing && (
              <input
                autoFocus
                aria-label="Note"
                className="rounded-xl bg-surface p-3"
                placeholder="Add a note"
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
            {error && (
              <p role="alert" className="text-bad text-sm">
                {error}
              </p>
            )}
            <div className="grid grid-cols-3 gap-[clamp(6px,1.2dvh,8px)] border-t border-line pt-[clamp(6px,1.5dvh,12px)]">
              {"123456789.0⌫".split("").map((k) => (
                <button
                  key={k}
                  aria-label={k === "⌫" ? "Backspace" : k}
                  className="h-[clamp(38px,6.6dvh,72px)] rounded-2xl bg-surface border border-line text-2xl font-semibold active:bg-brand-soft"
                  onClick={() => input(k === "⌫" ? amount.slice(0, -1) : amount + k)}
                >
                  {k}
                </button>
              ))}
            </div>
            {/* Pinned so Save stays visible when the screen is short (browser bars, keyboard, small phones). */}
            <div className="sticky bottom-0 z-10 -mx-5 bg-bg px-5 pb-1 pt-2">
              <Button big block disabled={!item || !day || toNum(amount) <= 0} loading={busy} onClick={submit}>
                Save {group.toLowerCase()}
              </Button>
            </div>
          </div>
        </fieldset>
      </div>
    </dialog>,
    document.body,
  );
}
