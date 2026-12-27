/**
 * Saving a new expense, shared by the add sheet and the Home card so both behave the same:
 * the server de-duplicates on client_id, and with no connection the expense waits on the phone
 * (same client_id) and syncs later.
 */
import { api, NetworkError } from "./api";
import { rupees, toNum } from "./format";
import { enqueue } from "./offline";
import { rememberCategory } from "./queries";
import type { Budget } from "./types";

export interface NewExpense {
  amount: string;
  category: string;
  note: string;
  spent_on: string;
}

/** "saved" on the server, or "queued" on this phone. Other errors (validation, server) are thrown. */
export async function addExpense(body: NewExpense, clientId: string): Promise<"saved" | "queued"> {
  try {
    await api("/expenses", { method: "POST", body: { ...body, client_id: clientId } });
    rememberCategory(body.category);
    return "saved";
  } catch (e) {
    if (!(e instanceof NetworkError)) throw e;
    enqueue({ client_id: clientId, ...body, queued_at: Date.now() });
    rememberCategory(body.category);
    return "queued";
  }
}

/** The confirmation shown after saving, with what's left for today when it applies. */
export async function savedMessage(result: "saved" | "queued", amount: string, label: string, date: string, today: string): Promise<string> {
  if (result === "queued") return "Saved on your phone. It'll sync when you're back online.";
  const b = await api<Budget>("/budget/current").catch(() => null);
  if (b && date === today && b.state !== "no_room") {
    return toNum(b.left_today) >= 0
      ? `Saved ${rupees(amount)} ${label.toLowerCase()}. ${rupees(b.left_today)} left for today.`
      : `Saved ${rupees(amount)}. Today's a bit over plan — that's okay, tomorrow resets.`;
  }
  return `Saved ${rupees(amount)} ${label.toLowerCase()}.`;
}
