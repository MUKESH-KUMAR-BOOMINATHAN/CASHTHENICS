import { useState } from "react";
import { friendlyDate, rupees, rupeesShort, toNum } from "../lib/format";

/**
 * Daily spending for the budget month. One series, one hue. Tap a bar for its value.
 * Zero days show as empty slots (not gaps); future days are faint; a dashed line marks the plan per day.
 */
export function DailyBars({
  days,
  planPerDay,
  today,
}: {
  days: { date: string; amount: string; future: boolean }[];
  planPerDay: number;
  today: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  if (days.length === 0) return null;
  const values = days.map((d) => toNum(d.amount));
  const max = Math.max(...values, planPerDay, 1);
  const H = 120;
  const n = days.length;
  const W = 320;
  const gap = 2;
  const bw = (W - gap * (n - 1)) / n;
  const planY = H - (planPerDay / max) * H;
  const active = sel ?? days.findIndex((d) => d.date === today);
  const shown = active >= 0 ? days[active] : null;

  return (
    <div>
      <div className="mb-2 flex h-6 items-baseline justify-between text-sm" aria-live="polite">
        {shown ? (
          <>
            <span className="text-muted">{friendlyDate(shown.date, today)}</span>
            <span className="num font-semibold">{shown.future ? "—" : rupees(shown.amount)}</span>
          </>
        ) : null}
      </div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full touch-pan-y" role="img" aria-label="Spending per day this month">
        {planPerDay > 0 && (
          <>
            <line x1={0} x2={W} y1={planY} y2={planY} stroke="var(--faint)" strokeDasharray="4 4" strokeWidth={1} />
          </>
        )}
        {days.map((d, i) => {
          const v = values[i];
          const h = v > 0 ? Math.max((v / max) * H, 3) : 0;
          const x = i * (bw + gap);
          const isSel = i === active;
          return (
            <g key={d.date} onClick={() => setSel(i)} onPointerEnter={() => setSel(i)}>
              {/* Large invisible hit target */}
              <rect x={x - gap / 2} y={0} width={bw + gap} height={H + 18} fill="transparent" />
              <rect x={x} y={H - 2} width={bw} height={2} rx={1} fill={d.future ? "var(--surface-2)" : "var(--line)"} />
              {h > 0 && (
                <path
                  d={roundedTop(x, H - h, bw, h, Math.min(4, bw / 2))}
                  fill={d.future ? "var(--bar-muted)" : isSel ? "var(--accent)" : "var(--bar)"}
                />
              )}
            </g>
          );
        })}
        {[0, Math.floor(n / 2), n - 1].map((i) => (
          <text key={i} x={i * (bw + gap) + bw / 2} y={H + 15} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize={10} fill="var(--faint)">
            {Number(days[i].date.slice(8))}
          </text>
        ))}
      </svg>
      {planPerDay > 0 && (
        <p className="mt-1 flex items-center gap-2 text-xs text-faint">
          <svg width="18" height="4" aria-hidden>
            <line x1="0" x2="18" y1="2" y2="2" stroke="var(--faint)" strokeDasharray="4 3" />
          </svg>
          Plan per day: {rupeesShort(planPerDay)}
        </p>
      )}
    </div>
  );
}

function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  r = Math.min(r, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/** Category breakdown as labelled horizontal bars, largest first. */
export function CategoryBars({
  rows,
  emojiFor,
  total,
}: {
  rows: { key: string; label: string; amount: string }[];
  emojiFor: (key: string) => string;
  total: number;
}) {
  const max = Math.max(...rows.map((r) => toNum(r.amount)), 1);
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => {
        const v = toNum(r.amount);
        const share = total > 0 ? Math.round((v * 100) / total) : 0;
        return (
          <li key={r.key}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-[15px]">
              <span className="truncate">
                <span aria-hidden className="mr-1.5">
                  {emojiFor(r.key)}
                </span>
                {r.label}
              </span>
              <span className="num shrink-0 font-semibold">
                {rupees(r.amount)} <span className="text-xs font-normal text-faint">{share}%</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-brand" style={{ width: `${(v / max) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
