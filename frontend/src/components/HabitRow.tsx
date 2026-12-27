import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { celebrate, tap } from "../lib/haptics";
import { useMe, useRefreshAll } from "../lib/queries";
import { increment, loadLayout } from "../lib/wheel";
import type { Habit } from "../lib/types";
import { useToast } from "./Toast";

const MILESTONES: Record<number, string> = {
  3: "3 days in a row. It's becoming a thing!",
  7: "A full week! 🔥",
  14: "Two weeks strong. Proud of you.",
  21: "21 days — that's a real habit now.",
  30: "30-day streak! Legendary.",
  50: "50 days. You're unstoppable.",
  100: "100 days! 🏆",
};


/**
 * One habit with its control. Every tap saves on its own (no Save button).
 * Number habits batch rapid taps into one request.
 */
export function HabitRow({ habit, day, compact }: { habit: Habit; day: string; compact?: boolean }) {
  const id = useMe().data!.id;
  const step = () => increment(loadLayout(id), habit);
  const isToday = habit.last7[habit.last7.length - 1]?.date === day;
  const dayLog = habit.last7.find((d) => d.date === day);
  const serverValue = isToday ? habit.today_value : (dayLog?.value ?? null);
  const [value, setValue] = useState<number | null>(serverValue);
  const [streak, setStreak] = useState(habit.current_streak);
  const timer = useRef<number | undefined>(undefined);
  const refreshAll = useRefreshAll();
  const toast = useToast();

  useEffect(() => {
    setValue(serverValue);
    setStreak(habit.current_streak);
  }, [serverValue, habit.current_streak]);

  const done = value !== null && value >= habit.target;

  async function save(v: number) {
    try {
      const r = await api<{ done: boolean; current_streak: number }>(`/habits/${habit.id}/logs/${day}`, {
        method: "PUT",
        body: { value: v },
      });
      const wasDone = serverValue !== null && serverValue >= habit.target;
      setStreak(r.current_streak);
      if (r.done && !wasDone) {
        if (MILESTONES[r.current_streak] && isToday) {
          celebrate();
          toast({ message: `${habit.icon} ${MILESTONES[r.current_streak]}`, tone: "good" });
        }
      }
      refreshAll();
    } catch (e) {
      setValue(serverValue);
      toast({ message: errorMessage(e) });
    }
  }

  function setAndSave(v: number, debounce = false) {
    setValue(v);
    window.clearTimeout(timer.current);
    if (debounce) timer.current = window.setTimeout(() => save(v), 450);
    else save(v);
  }

  const control =
    habit.kind === "bool" ? (
      <button
        onClick={() => {
          tap(done ? 6 : 14);
          setAndSave(done ? 0 : 1);
        }}
        aria-pressed={done}
        aria-label={`${habit.name}: ${done ? "done, tap to undo" : "mark as done"}`}
        className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 transition ${
          done ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-transparent active:bg-surface-2"
        }`}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </button>
    ) : (
      <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label={`${habit.name} amount`}>
        <button
          onClick={() => {
            tap(6);
            setAndSave(Number(Math.max(0, (value ?? 0) - step()).toFixed(6)), true);
          }}
          disabled={!value}
          aria-label={`Less ${habit.unit || habit.name}`}
          className="grid h-10 w-10 place-items-center rounded-full bg-surface-2 text-xl font-bold text-muted active:bg-line disabled:opacity-40 min-[380px]:h-11 min-[380px]:w-11"
        >
          −
        </button>
        <span className={`num min-w-11 whitespace-nowrap text-center text-[15px] font-bold ${done ? "text-brand" : ""}`} aria-live="polite">
          {fmt(value ?? 0)}
          <span className="text-xs font-medium text-faint">/{fmt(habit.target)}</span>
        </span>
        <button
          onClick={() => {
            tap(10);
            setAndSave(Number(((value ?? 0) + step()).toFixed(6)), true);
          }}
          aria-label={`More ${habit.unit || habit.name}`}
          className={`grid h-10 w-10 place-items-center rounded-full text-xl font-bold active:opacity-80 min-[380px]:h-11 min-[380px]:w-11 ${
            done ? "bg-brand text-brand-ink" : "bg-brand-soft text-brand"
          }`}
        >
          +
        </button>
      </div>
    );

  return (
    <div className={`flex items-center gap-2.5 ${compact ? "py-2" : "py-3"}`}>
      <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-2xl bg-surface-2 text-xl min-[380px]:grid" aria-hidden>
        {habit.icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{habit.name}</p>
        <p className="truncate text-sm text-muted">
          {streak > 0 ? (
            <span>
              <span aria-hidden>🔥 </span>
              {streak} day{streak === 1 ? "" : "s"}
            </span>
          ) : habit.kind === "number" ? (
            `Goal: ${fmt(habit.target)} ${habit.unit}`
          ) : (
            "Start a streak today"
          )}
        </p>
      </div>
      {control}
    </div>
  );
}

function fmt(n: number): string {
  return n.toLocaleString("en-IN", {maximumFractionDigits: 2});
}
