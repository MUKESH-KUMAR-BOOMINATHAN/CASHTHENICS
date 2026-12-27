import type { Goal, Habit, Meta } from "./types";

export const groups = ["Expense", "Credit", "Habits", "Savings"] as const;
export type Group = (typeof groups)[number];
export type Item = { key: string; label: string; icon: string; short?: string; habit?: Habit; hint?: string };
export type Choices = Record<Group, Item[]>;
export type Layout = {
  order: Group[];
  tap: string;
  vibration: boolean;
  pins: Partial<Record<Group, string[]>>;
  increments: Record<string, number>;
};
export const defaults: Layout = {
  order: [...groups],
  tap: "Wheel",
  vibration: true,
  pins: {},
  increments: {},
};
export const symbols = { Expense: "receipt", Credit: "wallet", Habits: "check", Savings: "pig" };
export const storageKey = (id: number) => "ct.wheel.v1." + id;
export function loadLayout(id: number): Layout {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey(id)) || "null");
    if (
      data?.order?.length &&
      data.order.every((g: Group) => groups.includes(g)) &&
      data.increments &&
      data.pins
    )
      return data;
  } catch {
    /* Device storage unavailable. */
  }
  return defaults;
}

export function choices(meta: Meta | undefined, habits: Habit[], goals: Goal[], layout: Layout): Choices {
  const first = ["travel", "snacks", "food_delivery", "shopping"];
  const aliases: Record<string, string> = {
    food_delivery: "Food",
    snacks: "Snacks",
    mess_extras: "Mess",
    money_home: "Home",
    entertainment: "Fun",
    recharge_bills: "Bills",
  };
  return {
    Expense: (meta?.categories ?? [])
      .map((c) => ({ key: c.key, label: c.label, short: aliases[c.key], icon: c.emoji }))
      .sort((a, b) => ((first.indexOf(a.key) + 13) % 13) - ((first.indexOf(b.key) + 13) % 13)),
    Credit: ["Gift", "Refund", "Freelance", "Cashback", "Bonus", "Interest", "Other"].map((key, i) => ({
      key,
      label: key,
      icon: ["🎁", "↩", "💼", "%", "✨", "↗", "＋"][i],
    })),
    Habits: habits.map((h) => ({
      key: String(h.id),
      label: h.name,
      icon: h.icon,
      habit: h,
      hint: h.kind === "bool" ? (h.done_today ? "Done ✓" : "Mark done") : "+" + increment(layout, h),
    })),
    Savings: goals.map((g) => ({ key: String(g.id), label: g.name, icon: g.emoji })),
  };
}
export function increment(layout: Layout, h: Habit) {
  return (
    layout.increments[h.id] ||
    (/^(minutes?|min|mins|pages?)$/i.test(h.unit)
      ? 10
      : h.target >= 1000
        ? 500
        : h.target >= 100
          ? 10
          : h.target <= 3
            ? 0.5
            : 1)
  );
}
export function pinned(layout: Layout, g: Group, all: Item[]) {
  const max = g === "Habits" ? 3 : 4;
  return (layout.pins[g] ?? all.map((i) => i.key))
    .flatMap((key) => all.filter((i) => i.key === key))
    .slice(0, max);
}
export function slots(layout: Layout, g: Group, all: Item[]) {
  const items = pinned(layout, g, all);
  if (items.length < all.length) items.push({ key: "more", label: "More", icon: "•••" });
  else if (g === "Habits" || g === "Savings") {
    if (items.length < (g === "Habits" ? 3 : 4)) items.push({ key: "new", label: "New", icon: "＋" });
  }
  return items;
}
// Angles run from the left edge through twelve o'clock to the right edge.
export function sector(x: number, up: number, count: number) {
  if (!count || up < -6 || Math.hypot(x, up) < 34) return -1;
  return Math.min(count - 1, Math.floor((Math.atan2(Math.max(0, up), -x) * count) / Math.PI));
}
