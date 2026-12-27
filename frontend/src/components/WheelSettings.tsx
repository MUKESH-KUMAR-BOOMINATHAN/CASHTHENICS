import { useState } from "react";
import { useGoals, useHabits, useMeta } from "../lib/queries";
import {
  choices,
  defaults,
  groups,
  increment,
  loadLayout,
  pinned,
  storageKey,
  symbols,
  type Group,
} from "../lib/wheel";
import { ActionFan } from "./ActionFan";
import { Button, Card, CardTitle } from "./ui";
import { useToast } from "./Toast";

export function WheelSettings({ id }: { id: number }) {
  const [edit, setEdit] = useState(false);
  const [draft, set] = useState(() => loadLayout(id));
  const [group, select] = useState<Group>("Expense");
  const habits = useHabits().data?.habits ?? [];
  const numeric = habits.filter((h) => h.kind === "number");
  const [reset, resetInputs] = useState(0);
  const invalid = numeric.some((h) => {
    const v = draft.increments[h.id];
    return v !== undefined && !(v >= 0.01 && v <= 1000000 && Number(v.toFixed(2)) === v);
  });
  const items = choices(useMeta().data, habits, useGoals().data ?? [], draft);
  const toast = useToast();
  const pins = pinned(draft, group, items[group]).map((i) => i.key);
  const max = group === "Habits" ? 3 : 4;
  const update = (next: string[]) => set({ ...draft, pins: { ...draft.pins, [group]: next } });
  function save() {
    try {
      localStorage.setItem(storageKey(id), JSON.stringify(draft));
      window.dispatchEvent(new Event("ct-wheel"));
      setEdit(false);
      toast({ message: "Action button saved on this device." });
    } catch {
      toast({ message: "Allow storage to save your layout." });
    }
  }
  const row = "flex items-center min-h-11 gap-2 text-sm";
  const selectStyle = "w-full rounded-xl bg-surface-2 p-3 text-ink";
  return (
    <Card>
      <CardTitle
        action={
          <button
            className="min-h-11 text-brand text-sm"
            onClick={() => {
              set(loadLayout(id));
              setEdit(!edit);
            }}
          >
            {edit ? "Cancel" : "Configure"}
          </button>
        }
      >
        Action button
      </CardTitle>
      {!edit ? (
        <p className="text-sm text-muted">Customize the wheel, single tap and amount added per habit.</p>
      ) : (
        <div className="grid gap-3">
          <label className="grid gap-1 text-sm font-semibold">
            Single tap
            <select
              className={selectStyle}
              value={draft.tap}
              onChange={(e) => set({ ...draft, tap: e.target.value })}
            >
              <option value="Wheel">Open action wheel</option>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
              {habits.map((h) => (
                <option key={h.id} value={"habit:" + h.id}>
                  Log {h.name}
                </option>
              ))}
            </select>
          </label>
          <label className={row}>
            <input
              type="checkbox"
              checked={draft.vibration}
              onChange={(e) => set({ ...draft, vibration: e.target.checked })}
            />
            Vibrate on selection
          </label>
          {numeric.length > 0 && (
            <section key={reset} className="rounded-2xl bg-surface-2 p-3 grid gap-2">
              <h3 className="font-bold">Amount per tap</h3>
              <p className="text-sm text-muted">
                Used by the wheel and the + and − buttons. Your daily targets stay the same.
              </p>
              {numeric.map((h) => (
                <label key={h.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0 break-words font-semibold">
                    {h.icon} {h.name}
                    <span className="block font-normal text-muted">{h.unit || "units"} per tap</span>
                  </span>
                  +{" "}
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    aria-label={h.name + " increment"}
                    className="w-24 rounded-xl bg-surface p-3"
                    defaultValue={increment(draft, h)}
                    onChange={(e) =>
                      set({ ...draft, increments: { ...draft.increments, [h.id]: e.target.valueAsNumber } })
                    }
                  />
                </label>
              ))}
              {invalid && (
                <p role="alert" className="text-sm text-bad">
                  Choose 0.01 to 1,000,000 with up to two decimal places.
                </p>
              )}
            </section>
          )}
          <h3 className="font-bold">Action wheel</h3>
          <ActionFan
            group={null}
            items={draft.order.map((key) => ({ key, label: key, icon: symbols[key] }))}
            index={draft.order.indexOf(group)}
            choose={(i) => select(draft.order[i])}
            back={() => {}}
          />
          <p className="text-sm text-muted">Enable actions and arrange them from left to right.</p>
          {[...draft.order, ...groups.filter((g) => !draft.order.includes(g))].map((g, i) => {
            const enabled = draft.order.includes(g);
            const move = (offset: number) => {
              const order = [...draft.order];
              order.splice(i, 1);
              order.splice(i + offset, 0, g);
              set({ ...draft, order });
            };
            return (
              <div key={g} className={row} data-wheel-row={enabled ? i : undefined}>
                {enabled && (
                  <span
                    aria-hidden
                    className="grid place-items-center size-10 touch-none select-none cursor-grab text-xl text-muted"
                    onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                    onPointerUp={(e) => {
                      const target = document
                        .elementFromPoint(e.clientX, e.clientY)
                        ?.closest("[data-wheel-row]")
                        ?.getAttribute("data-wheel-row");
                      if (target != null) move(Number(target) - i);
                    }}
                  >
                    ⠿
                  </span>
                )}
                <label className="flex flex-1 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={enabled && draft.order.length === 1}
                    onChange={() =>
                      set({
                        ...draft,
                        order: enabled ? draft.order.filter((a) => a !== g) : [...draft.order, g],
                      })
                    }
                  />
                  {g}
                </label>
                {enabled &&
                  [-1, 1].map((dir) => (
                    <button
                      key={dir}
                      className="size-11 text-lg rounded-xl bg-surface-2 disabled:opacity-30"
                      disabled={!draft.order[i + dir]}
                      aria-label={"Move " + g + (dir < 0 ? " left" : " right")}
                      onClick={() => move(dir)}
                    >
                      {dir < 0 ? "←" : "→"}
                    </button>
                  ))}
              </div>
            );
          })}
          <label className="text-sm font-semibold grid gap-1">
            Customize shortcuts
            <select className={selectStyle} value={group} onChange={(e) => select(e.target.value as Group)}>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <p className="text-sm text-muted">
            Pin up to {max} in the order you want. Unpin one to make space.
          </p>
          {!items[group].length && (
            <p className="text-sm">Create a {group === "Habits" ? "habit" : "goal"} first.</p>
          )}
          {items[group].map((i) => {
            const index = pins.indexOf(i.key);
            return (
              <div className={row} key={i.key}>
                <button
                  aria-pressed={index >= 0}
                  disabled={index < 0 && pins.length >= max}
                  className="flex flex-1 items-center gap-2 text-left min-h-11 disabled:opacity-50 break-all"
                  onClick={() => update(index >= 0 ? pins.filter((k) => k !== i.key) : [...pins, i.key])}
                >
                  <span
                    className={
                      "shrink-0 grid size-7 place-items-center rounded-full " +
                      (index < 0 ? "bg-surface-2" : "bg-brand text-brand-ink")
                    }
                  >
                    {index < 0 ? "+" : index + 1}
                  </span>
                  {i.icon} {i.label}
                </button>
              </div>
            );
          })}
          <Button block onClick={save} disabled={invalid}>
            Save layout
          </Button>
          <button
            className="min-h-11 text-sm text-brand"
            onClick={() => {
              set(defaults);
              resetInputs((n) => n + 1);
              select("Expense");
            }}
          >
            Reset layout
          </button>
        </div>
      )}
    </Card>
  );
}
