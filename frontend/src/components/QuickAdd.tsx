import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { tap } from "../lib/haptics";
import { createHold } from "../lib/hold";
import { useDashboard, useGoals, useHabits, useMe, useMeta, useRefreshAll } from "../lib/queries";
import { choices, increment, loadLayout, sector, slots, symbols, type Group, type Item } from "../lib/wheel";
import type { Habit, HabitSummary } from "../lib/types";
import { ActionFan } from "./ActionFan";
import { WheelEntry, type Draft } from "./WheelEntry";
import { newClientId } from "../lib/offline";
import { useToast } from "./Toast";

type Fan = { group: Group | null; index: number; bottom: number; width: number };
export default function QuickAdd() {
  const id = useMe().data!.id;
  const [layout, setLayout] = useState(() => loadLayout(id));
  const habits = useHabits().data,
    goals = useGoals().data,
    meta = useMeta().data,
    today = useDashboard().data?.today;
  const lists = choices(meta, habits?.habits ?? [], goals ?? [], layout);
  const refresh = useRefreshAll(),
    toast = useToast(),
    navigate = useNavigate();
  const [entry, setEntry] = useState<{ group: Group; key: string }>();
  const [fan, render] = useState<Fan>();
  const current = useRef<Fan | undefined>(undefined);
  const button = useRef<HTMLButtonElement>(null);
  const dwell = useRef<number | undefined>(undefined);
  const pointer = useRef<number | undefined>(undefined);
  const pending = useRef(false);
  const saving = useRef(false);
  const drafts = useRef<Partial<Record<Group, Draft>>>({});
  const dragged = useRef(false);
  const cancelPressed = useRef(false);
  const root = layout.order.map((key) => ({ key, label: key, icon: symbols[key] }));
  const options = (g: Group | null): Item[] => (g ? slots(layout, g, lists[g]) : root);
  const buzz = (ms: number) => {
    if (layout.vibration) tap(ms);
  };
  function update(next?: Fan) {
    window.clearTimeout(dwell.current);
    current.current = next;
    render(next);
  }
  function open(group: Group | null = null) {
    cancelPressed.current = false;
    const rect = button.current!.getBoundingClientRect();
    update({
      group,
      index: -1,
      bottom: window.innerHeight - rect.top - rect.height / 2,
      width: Math.min(448, innerWidth, innerHeight * 1.2),
    });
    buzz(16);
  }
  const show = useRef(open);
  show.current = open;
  const [hold] = useState(() => createHold(() => show.current()));
  const back = useRef(() => {});
  back.current = () => {
    if (saving.current) return;
    hold.cancel();
    pointer.current = undefined;
    if (entry) {
      setEntry(undefined);
      open(entry.group);
    } else if (current.current?.group) open();
    else update();
  };
  // Keep a single history marker for the whole interaction. A phone Back
  // gesture consumes one level, even if the user opened it by dragging.
  const visible = !!fan || !!entry;
  useEffect(() => {
    if (!visible) {
      drafts.current = {};
      return;
    }
    const marker = { ...history.state, ctWheel: Math.random() };
    history.pushState(marker, "");
    const pop = () => {
      back.current();
      if (current.current || saving.current) history.pushState(marker, "");
    };
    window.addEventListener("popstate", pop);
    return () => {
      window.removeEventListener("popstate", pop);
      if (history.state?.ctWheel === marker.ctWheel) history.back();
    };
  }, [visible]);
  useEffect(() => {
    function reload() {
      setLayout(loadLayout(id));
    }
    function cancel() {
      hold.cancel();
      pointer.current = undefined;
      update();
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape" && current.current) back.current();
    }
    window.addEventListener("ct-wheel", reload);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", esc);
    return () => {
      hold.stop();
      window.clearTimeout(dwell.current);
      window.removeEventListener("ct-wheel", reload);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", esc);
    };
  }, [id, hold]);
  useEffect(() => {
    if (!fan) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
    };
  }, [!!fan]);

  async function log(h: Habit) {
    if (pending.current) return;
    pending.current = true;
    try {
      const data = await api<HabitSummary>("/habits");
      const latest = data.habits.find((i) => i.id === h.id);
      if (!latest) throw new Error("Habit unavailable");
      const before = latest.today_value;
      if (h.kind === "bool" && before) {
        toast({ message: h.name + " already complete today." });
        return;
      }
      const value = h.kind === "bool" ? 1 : Number(((before ?? 0) + increment(layout, h)).toFixed(6));
      const url = "/habits/" + h.id + "/logs/" + data.today;
      await api(url, { method: "PUT", body: { value } });
      void refresh();
      toast({
        message: h.name + " · " + (h.kind === "bool" ? "Done" : value + "/" + h.target + " " + h.unit),
        duration: 5000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              const fresh = await api<HabitSummary>("/habits");
              if (
                fresh.today !== data.today ||
                fresh.habits.find((i) => i.id === h.id)?.today_value !== value
              ) {
                toast({ message: "This habit has changed. Check it in Habits." });
                return;
              }
              await api(
                url,
                before === null ? { method: "DELETE" } : { method: "PUT", body: { value: before } },
              );
              void refresh();
              toast({ message: "Undone." });
            } catch (e) {
              toast({ message: errorMessage(e) });
            }
          },
        },
      });
    } catch (e) {
      toast({ message: errorMessage(e) });
    } finally {
      pending.current = false;
    }
  }
  function pick(group: Group, item?: Item) {
    update();
    if (item?.habit) {
      void log(item.habit);
      return;
    }
    if (group === "Habits") {
      navigate(item?.key === "new" ? "/habits?add=1" : "/habits", { replace: true });
      return;
    }
    if (group === "Savings" && (item?.key === "new" || !lists.Savings.length)) {
      navigate("/money?tab=plan&goal=1", { replace: !!current.current || !!history.state?.ctWheel });
      return;
    }
    if (!today || !lists[group].length) {
      toast({ message: "Still loading. Try again in a moment." });
      return;
    }
    drafts.current[group] ??= { amount: "", note: "", day: today, client: newClientId() };
    setEntry({ group, key: item && item.key !== "more" ? item.key : "" });
  }
  function shortcut() {
    if (layout.tap === "Wheel") {
      open();
      return;
    }
    const h = habits?.habits.find((i) => "habit:" + i.id === layout.tap);
    buzz(8);
    if (h) void log(h);
    else if (layout.tap.startsWith("habit:") || layout.tap === "Habits") open("Habits");
    else pick(layout.tap as Group);
  }
  function choose(index: number) {
    const state = current.current;
    if (!state) return;
    const item = options(state.group)[index];
    if (!item) return;
    if (!state.group) open(item.key as Group);
    else pick(state.group, item);
  }
  function move(x: number, y: number) {
    const state = current.current;
    if (!state) {
      hold.move(x, y);
      return;
    }
    const dx = x - innerWidth / 2,
      up = innerHeight - state.bottom - y;
    if (state.group && Math.hypot(dx, up) < Math.max(36, state.width * 0.15)) {
      open();
      return;
    }
    const index = sector(dx, up, options(state.group).length);
    if (index === state.index) return;
    update({ ...state, index });
    if (index < 0) return;
    dragged.current = true;
    buzz(6);
    if (!state.group) {
      // Let the thumb settle before changing the available targets.
      dwell.current = window.setTimeout(() => {
        const group = root[index].key;
        // Require deliberate movement on the second ring before logging anything.
        update({ ...state, group, index: -1 });
        buzz(12);
      }, 300);
    }
  }
  const items = options(fan?.group ?? null),
    active = items[fan?.index ?? -1],
    h = active?.habit;
  return (
    <div className="flex flex-1 flex-col items-center">
      <button
        ref={button}
        aria-label={"Quick add: " + (layout.tap.startsWith("habit:") ? "log habit" : layout.tap)}
        title="Tap to add or hold and slide"
        className="-mt-6 grid size-14 touch-none select-none place-items-center rounded-full bg-brand text-brand-ink shadow-lg ring-4 ring-bg outline-2 outline-offset-2 outline-brand/40 active:scale-95"
        style={{ WebkitTouchCallout: "none" } as React.CSSProperties}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          dragged.current = false;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          hold.start(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.pointerId === pointer.current) move(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointer.current !== e.pointerId) return;
          pointer.current = undefined;
          hold.stop();
          const state = current.current;
          if (!state) return;
          if (state.index >= 0) choose(state.index);
          else if (
            !state.group &&
            dragged.current &&
            Math.hypot(e.clientX - innerWidth / 2, innerHeight - state.bottom - e.clientY) < 28
          )
            update();
        }}
        onPointerCancel={() => {
          pointer.current = undefined;
          hold.cancel();
          update();
        }}
        onLostPointerCapture={() => {
          if (pointer.current !== undefined) {
            pointer.current = undefined;
            hold.cancel();
            update();
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (hold.allowClick(e.detail)) shortcut();
        }}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <button
        className="min-h-6 w-full text-[11px] font-semibold text-brand"
        aria-label="Open action wheel"
        onClick={() => open()}
      >
        Add ▴
      </button>
      {fan &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-gradient-to-b from-black/45 via-[#021f1d]/85 to-[#021f1d]/95 backdrop-blur-[3px] text-white touch-none select-none"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) update();
            }}
          >
            <div
              className="absolute left-1/2 -translate-x-1/2"
              style={{ bottom: fan.bottom, width: fan.width }}
            >
              <div className="mb-4 text-center px-3" aria-live="polite">
                <p className="font-bold text-2xl break-words">
                  {active?.label ||
                    (fan.group
                      ? {
                          Expense: "What did you spend on?",
                          Credit: "Where did it come from?",
                          Habits: "Log a habit",
                          Savings: "Choose a goal",
                        }[fan.group]
                      : "Quick add")}
                </p>
                {h && (
                  <p className="font-semibold">
                    {h.today_value ?? 0} / {h.target} {h.unit}
                  </p>
                )}
                <p className="text-sm mt-1">
                  {!active
                    ? fan.group === "Habits"
                      ? "Tap once to log. Undo is available."
                      : fan.group
                        ? "Tap a shortcut or switch actions"
                        : "Tap an action below"
                    : !fan.group
                      ? "Hold here for shortcuts"
                      : h
                        ? "Release · " + active.hint
                        : active.key === "new" || active.key === "more"
                          ? "Release to open"
                          : "Release to enter amount"}
                </p>
                {fan.group && (
                  <div
                    className="mt-4 flex bg-white/10 rounded-2xl p-1"
                    role="group"
                    aria-label="Switch action"
                  >
                    {layout.order.map((g) => (
                      <button
                        key={g}
                        aria-pressed={g === fan.group}
                        onClick={() => open(g)}
                        className={
                          "flex-1 min-h-11 text-[13px] font-semibold rounded-xl " +
                          (g === fan.group ? "bg-[#ffda81] text-[#073e37]" : "text-white")
                        }
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div key={fan.group ?? "root"} className="wheel-enter">
                <ActionFan
                  items={items}
                  index={fan.index}
                  group={fan.group}
                  choose={choose}
                  back={() => open()}
                />
              </div>
            </div>
            {fan.group && (
              <button
                className="absolute text-sm font-semibold min-h-11 px-3 rounded-full bg-white/10 -translate-x-1/2 translate-y-1/2"
                style={{ bottom: fan.bottom - 21, left: "calc(50% - " + fan.width * 0.32 + "px)" }}
                onClick={() => open()}
              >
                ← Back
              </button>
            )}
            <button
              aria-label="Cancel"
              onPointerDown={() => { cancelPressed.current = true; }}
              onClick={(e) => {
                // Touch browsers may retarget the original hold's click to this new button.
                if (e.detail === 0 || cancelPressed.current) update();
              }}
              className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 rounded-full bg-[#095b52] text-white size-14 text-3xl ring-2 ring-white"
              style={{ bottom: fan.bottom }}
            >
              ×
            </button>
            {fan.group && (
              <button
                className="absolute text-sm font-semibold min-h-11 px-3 rounded-full bg-white/10 -translate-x-1/2 translate-y-1/2"
                style={{ bottom: fan.bottom - 21, left: "calc(50% + " + fan.width * 0.32 + "px)" }}
                onClick={() => update()}
              >
                Close
              </button>
            )}
          </div>,
          document.body,
        )}
      {entry && today && (
        <WheelEntry
          draft={drafts.current[entry.group]!}
          remember={(value) => {
            drafts.current[entry.group] = value;
          }}
          group={entry.group}
          initial={entry.key}
          items={lists[entry.group]}
          today={today}
          savingRef={saving}
          back={() => back.current()}
          close={() => setEntry(undefined)}
        />
      )}
    </div>
  );
}
