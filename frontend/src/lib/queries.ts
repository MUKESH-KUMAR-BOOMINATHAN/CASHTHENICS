import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { Dashboard, ExpenseList, Goal, HabitSummary, Me, Meta, WrapIndex } from "./types";

export const keys = {
  me: ["me"] as const,
  meta: ["meta"] as const,
  dashboard: ["dashboard"] as const,
  expenses: (f: object) => ["expenses", f] as const,
  habits: ["habits"] as const,
  goals: ["goals"] as const,
  budget: ["budget"] as const,
  limits: ["limits"] as const,
  dailyPlan: ["daily-plan"] as const,
  wrappedIndex: ["wrapped"] as const,
};

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: () => api<Me>("/me") });

export const useMeta = () =>
  useQuery({ queryKey: keys.meta, queryFn: () => api<Meta>("/meta"), staleTime: Infinity });

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: () => api<Dashboard>("/dashboard") });

export const useHabits = () => useQuery({ queryKey: keys.habits, queryFn: () => api<HabitSummary>("/habits") });

export const useGoals = () => useQuery({ queryKey: keys.goals, queryFn: () => api<Goal[]>("/goals") });

export const useWrappedIndex = () =>
  useQuery({ queryKey: keys.wrappedIndex, queryFn: () => api<WrapIndex>("/wrapped") });

export function useExpenses(f: { from?: string; to?: string; category?: string }) {
  const qs = new URLSearchParams();
  if (f.from) qs.set("from", f.from);
  if (f.to) qs.set("to", f.to);
  if (f.category) qs.set("category", f.category);
  return useQuery({
    queryKey: keys.expenses(f),
    queryFn: () => api<ExpenseList>(`/expenses?${qs.toString()}`),
  });
}

/** After any money or habit change, refresh everything that shows those numbers. */
export function useRefreshAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.dashboard }),
      qc.invalidateQueries({ queryKey: ["expenses"] }),
      qc.invalidateQueries({ queryKey: keys.budget }),
      qc.invalidateQueries({ queryKey: keys.limits }),
      qc.invalidateQueries({ queryKey: keys.dailyPlan }),
      qc.invalidateQueries({ queryKey: keys.habits }),
      qc.invalidateQueries({ queryKey: keys.goals }),
      qc.invalidateQueries({ queryKey: keys.wrappedIndex }),
      qc.invalidateQueries({ queryKey: ["wrap"] }),
    ]);
}

/** Categories ordered by what this phone used most recently (spec: last used first). */
const RECENT_KEY = "ct.recent-categories";

export function recentCategories(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}

export function rememberCategory(key: string) {
  try {
    const next = [key, ...recentCategories().filter((k) => k !== key)].slice(0, 11);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}
