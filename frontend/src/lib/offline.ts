/**
 * Offline expense queue. An expense saved without signal waits here and syncs
 * when the connection returns. Each item carries the client_id the server uses
 * to de-duplicate, so a retry can never create a second copy.
 */
import { api, ApiError, NetworkError } from "./api";
import { clearOfflineCopy } from "./persist";

export interface QueuedExpense {
  client_id: string;
  amount: string;
  category: string;
  note: string;
  spent_on: string;
  queued_at: number;
}

const KEY = "ct.pending-expenses";

function read(): QueuedExpense[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as QueuedExpense[]) : [];
  } catch {
    return [];
  }
}

function write(items: QueuedExpense[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* storage full or blocked: nothing more we can do offline */
  }
  window.dispatchEvent(new Event("ct-queue-changed"));
}

export function pending(): QueuedExpense[] {
  return read();
}

export function enqueue(item: QueuedExpense) {
  write([...read().filter((i) => i.client_id !== item.client_id), item]);
}

export function newClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Remove every locally stored per-user item. Call on sign-out and account deletion so a shared device never leaks or replays another person's data. */
export function clearLocalUserData() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem("ct.recent-categories");
  } catch {
    /* storage blocked: nothing to clear */
  }
  void clearOfflineCopy(); // the saved copy of the user's screens (IndexedDB)
  window.dispatchEvent(new Event("ct-queue-changed"));
}

let flushing = false;

/** Send queued expenses. Returns how many synced. */
export async function flushQueue(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  let synced = 0;
  try {
    for (const item of read()) {
      try {
        await api("/expenses", {
          method: "POST",
          body: {
            client_id: item.client_id,
            amount: item.amount,
            category: item.category,
            note: item.note,
            spent_on: item.spent_on,
          },
        });
        write(read().filter((i) => i.client_id !== item.client_id));
        synced++;
      } catch (e) {
        if (e instanceof NetworkError) break; // still offline; try again later
        if (e instanceof ApiError && e.status === 401) break; // signed out; keep for after sign-in
        // Temporary server failures and throttling must not discard an expense.
        if (!(e instanceof ApiError) || e.status === 429 || e.status >= 500) break;
        // The server rejected it (e.g. invalid): drop it rather than retry forever.
        write(read().filter((i) => i.client_id !== item.client_id));
      }
    }
  } finally {
    flushing = false;
  }
  return synced;
}
