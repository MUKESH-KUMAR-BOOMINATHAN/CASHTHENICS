import { useEffect, useRef, useState, type ReactNode } from "react";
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
  type Layout,
} from "../lib/wheel";
import { ActionFan } from "./ActionFan";
import { Card, CardTitle, Segmented } from "./ui";
import { useToast } from "./Toast";

/**
 * Action button settings. Every change is saved on this device at once: the old layout kept
 * changes in a draft until "Save layout", a button about a screen-length below the controls,
 * so choices made at the top looked as if they did nothing (founder report, 27 Dec 2026).
 */
export function WheelSettings({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  const [layout, setLayout] = useState<Layout>(() => loadLayout(id));
  const [group, select] = useState<Group>("Expense");
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<number>();
  const toast = useToast();
  const habits = useHabits().data?.habits ?? [];
  const numeric = habits.filter((h) => h.kind === "number");
  const items = choices(useMeta().data, habits, useGoals().data ?? [], layout);

  useEffect(() => () => window.clearTimeout(savedTimer.current), []);

  function commit(next: Layout) {
    setLayout(next);
    try {
      localStorage.setItem(storageKey(id), JSON.stringify(next));
      window.dispatchEvent(new Event("ct-wheel"));
      setSaved(true);
      window.clearTimeout(savedTimer.current);
      savedTimer.current = window.setTimeout(() => setSaved(false), 1500);
    } catch {
      toast({ message: "Allow storage to save your layout." });
    }
  }

  const tapLabel =
    layout.tap === "Wheel"
      ? "opens the wheel"
      : layout.tap.startsWith("habit:")
        ? "logs " + (habits.find((h) => "habit:" + h.id === layout.tap)?.name ?? "a habit")
        : "adds " + layout.tap.toLowerCase();

  return (
    <Card>
      <CardTitle
        action={
          <div className="flex items-center gap-3">
            <span aria-live="polite" className={`text-xs font-semibold text-good transition-opacity ${saved ? "opacity-100" : "opacity-0"}`}>
              {saved ? "Saved ✓" : ""}
            </span>
            <button className="min-h-11 text-sm font-semibold text-brand" aria-label={open ? "Done" : "Configure"} onClick={() => setOpen(!open)}>
              {open ? "Done" : "Configure"}
            </button>
          </div>
        }
      >
        Action button
      </CardTitle>

      {!open ? (
        <p className="text-sm text-muted">
          Tap + {tapLabel}. The wheel shows {layout.order.join(", ")}.
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          <Section title="When you tap +">
            <select
              aria-label="Single tap"
              className="min-h-12 w-full rounded-2xl border border-line bg-surface-2 px-4 text-ink"
              value={layout.tap}
              onChange={(e) => commit({ ...layout, tap: e.target.value })}
            >
              <option value="Wheel">Open the action wheel</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  Add {g === "Habits" ? "a habit" : g.toLowerCase()} straight away
                </option>
              ))}
              {habits.map((h) => (
                <option key={h.id} value={"habit:" + h.id}>
                  Log {h.name} straight away
                </option>
              ))}
            </select>
            <p className="text-xs text-faint">Holding + always opens the wheel, whatever you pick here.</p>
          </Section>

          <Section title="Wheel">
            {/* A static preview: nothing is highlighted, so it can't look like a selection. */}
            <div className="pointer-events-none mx-auto w-full max-w-[300px]" aria-hidden ref={(el) => el?.setAttribute("inert", "")}>
              <ActionFan
                group={null}
                items={layout.order.map((key) => ({ key, label: key, icon: symbols[key] }))}
                index={-1}
                choose={() => {}}
                back={() => {}}
              />
            </div>
            <ul className="flex flex-col divide-y divide-line">
              {[...layout.order, ...groups.filter((g) => !layout.order.includes(g))].map((g) => {
                const at = layout.order.indexOf(g);
                const on = at >= 0;
                const move = (dir: number) => {
                  const order = [...layout.order];
                  order.splice(at, 1);
                  order.splice(at + dir, 0, g);
                  commit({ ...layout, order });
                };
                return (
                  <li key={g} className="flex min-h-14 items-center gap-3">
                    <Switch
                      label={g}
                      checked={on}
                      disabled={on && layout.order.length === 1}
                      onChange={() => commit({ ...layout, order: on ? layout.order.filter((a) => a !== g) : [...layout.order, g] })}
                    />
                    <span className={`flex-1 font-medium ${on ? "" : "text-faint"}`}>{g}</span>
                    {on && (
                      <div className="flex gap-1.5">
                        {[-1, 1].map((dir) => (
                          <button
                            key={dir}
                            className="grid size-10 place-items-center rounded-xl bg-surface-2 text-lg disabled:opacity-25"
                            disabled={!layout.order[at + dir]}
                            aria-label={"Move " + g + (dir < 0 ? " left" : " right")}
                            onClick={() => move(dir)}
                          >
                            {dir < 0 ? "←" : "→"}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-faint">Turn actions on or off. Arrows move them left or right on the wheel.</p>
          </Section>

          <Section title="Shortcuts on each action">
            <Segmented
              label="Shortcuts for"
              value={layout.order.includes(group) ? group : layout.order[0]}
              options={layout.order.map((g) => ({ value: g, label: g }))}
              onChange={select}
            />
            <Shortcuts
              key={group}
              group={layout.order.includes(group) ? group : layout.order[0]}
              layout={layout}
              items={items}
              commit={commit}
            />
          </Section>

          {numeric.length > 0 && (
            <Section title="Amount per tap">
              <p className="text-xs text-faint">Used by the wheel and the + and − buttons. Your daily targets stay the same.</p>
              {numeric.map((h) => (
                <Increment
                  key={h.id}
                  name={h.name}
                  icon={h.icon}
                  unit={h.unit || "units"}
                  value={increment(layout, h)}
                  onValid={(v) => commit({ ...layout, increments: { ...layout.increments, [h.id]: v } })}
                />
              ))}
            </Section>
          )}

          <Section title="Vibration">
            <div className="flex min-h-12 items-center gap-3">
              <Switch label="Vibrate on selection" checked={layout.vibration} onChange={() => commit({ ...layout, vibration: !layout.vibration })} />
              <span className="flex-1">Vibrate when the wheel highlights an action</span>
            </div>
          </Section>

          <div className="flex items-center justify-between border-t border-line pt-4">
            <p className="text-xs text-faint">Changes save on this phone straight away.</p>
            <button
              className="min-h-11 px-2 text-sm font-semibold text-brand"
              onClick={() => {
                commit(defaults);
                select("Expense");
              }}
            >
              Reset to default
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-xs font-bold uppercase tracking-wider text-muted">{title}</h3>
      {children}
    </section>
  );
}

/** An on/off switch that matches the app's colours (native checkboxes rendered light blue in dark mode). */
function Switch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-brand" : "bg-surface-2 ring-1 ring-line"}`}
    >
      <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-[left] ${checked ? "left-6" : "left-1"}`} />
    </button>
  );
}

function Shortcuts({
  group,
  layout,
  items,
  commit,
}: {
  group: Group;
  layout: Layout;
  items: ReturnType<typeof choices>;
  commit: (next: Layout) => void;
}) {
  const all = items[group];
  const max = group === "Habits" ? 3 : 4;
  const pins = pinned(layout, group, all).map((i) => i.key);
  const save = (next: string[]) => commit({ ...layout, pins: { ...layout.pins, [group]: next } });
  if (!all.length) return <p className="text-sm text-muted">Create a {group === "Habits" ? "habit" : "savings goal"} first, then pin it here.</p>;
  const rest = all.filter((i) => !pins.includes(i.key));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-faint">
        On the wheel, in this order ({pins.length}/{max}). Tap one to remove it.
      </p>
      <div className="grid grid-cols-1 gap-2">
        {pins.map((key, n) => {
          const i = all.find((x) => x.key === key)!;
          return (
            <button
              key={key}
              aria-label={`Remove ${i.label} from the wheel`}
              onClick={() => save(pins.filter((k) => k !== key))}
              className="flex min-h-12 items-center gap-2 rounded-2xl border border-brand bg-brand-soft px-3 text-left text-sm font-semibold"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-xs text-brand-ink">{n + 1}</span>
              <span className="min-w-0 flex-1 truncate">
                {i.icon} {i.label}
              </span>
              <span aria-hidden className="text-muted">
                ✕
              </span>
            </button>
          );
        })}
      </div>
      {rest.length > 0 && (
        <>
          <p className="text-xs text-faint">{pins.length >= max ? "Remove one above to add another." : "Tap to add to the wheel:"}</p>
          <div className="flex flex-wrap gap-2">
            {rest.map((i) => (
              <button
                key={i.key}
                disabled={pins.length >= max}
                aria-label={`Add ${i.label} to the wheel`}
                onClick={() => save([...pins, i.key])}
                className="min-h-10 rounded-full border border-line bg-surface px-3 text-sm disabled:opacity-40"
              >
                {i.icon} {i.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Saves only valid amounts, so a half-typed value never reaches the wheel. */
function Increment({ name, icon, unit, value, onValid }: { name: string; icon: string; unit: string; value: number; onValid: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const v = Number(text);
  const ok = text.trim() !== "" && v >= 0.01 && v <= 1000000 && Number(v.toFixed(2)) === v;
  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-12 items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="font-medium">
            {icon} {name}
          </span>
          <span className="block text-xs text-muted">{unit} per tap</span>
        </span>
        <span className="text-muted">+</span>
        <input
          type="number"
          inputMode="decimal"
          min="0.01"
          max="1000000"
          step="0.01"
          aria-label={name + " increment"}
          aria-invalid={!ok || undefined}
          className={`min-h-12 w-24 rounded-2xl border bg-surface px-3 text-center ${ok ? "border-line" : "border-bad"}`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value.trim() !== "" && n >= 0.01 && n <= 1000000 && Number(n.toFixed(2)) === n) onValid(n);
          }}
        />
      </label>
      {!ok && (
        <p role="alert" className="text-xs text-bad">
          Use 0.01 to 1,000,000, with up to two decimals.
        </p>
      )}
    </div>
  );
}
