import type { Group, Item } from "../lib/wheel";

const paths: Record<string, string> = {
  receipt: "M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6M9 12h6",
  wallet: "M20 8V6H5a2 2 0 010-4h12v4M3 4v14a2 2 0 002 2h15v-5M22 10h-6v5h6z",
  check: "M22 12A10 10 0 112 12a10 10 0 0120 0M7 12l3 3 7-7",
  pig: "M4 11Q4 5 12 5l5-2v4l3 3h2v5h-3l-2 3v3h-3v-2H9v2H6v-4q-3-2-2-6L1 9M16 10v1M9 8h3",
  food_delivery: "M4 3v6q3 4 6 0V3M7 3v18M19 21V3q-6 3-4 11h4",
  travel: "M4 17V5q0-3 8-3t8 3v12zM4 11h16M6 17v4M18 17v4M8 14h1M15 14h1",
  shopping: "M4 7h16l1 14H3zM8 10V6a4 4 0 018 0v4",
  snacks: "M3 8h14v6q0 6-7 6t-7-6zM17 9q9 1 0 6M7 2v2M12 2v2",
  Freelance: "M2 7h20v13H2zM8 7V3h8v4M2 12h20M12 11v3",
  Refund: "M3 10a9 9 0 119 11M3 4v6h6",
  Gift: "M3 10h18v11H3zM2 6h20v4H2zM12 21V6C1 7 7-4 12 6c5-10 11 1 0 0",
};
const point = (angle: number, r: number) => [200 - Math.cos(angle) * r, 200 - Math.sin(angle) * r];
export function ActionFan({
  items,
  index,
  group,
  choose,
  back,
}: {
  items: Item[];
  index: number;
  group: Group | null;
  choose: (i: number) => void;
  back: () => void;
}) {
  const step = Math.PI / items.length;
  return (
    <svg
      viewBox="0 0 400 202"
      className="w-full overflow-visible select-none"
      role="group"
      aria-label={group || "Actions"}
    >
      {items.map((item, i) => {
        const active = i === index;
        const a = i * step,
          b = a + step,
          mid = (a + b) / 2;
        const r = active ? 197 : 187,
          inner = group ? 78 : 61;
        const [x, y] = point(mid, group ? 131 : 123);
        const d =
          "M" +
          point(a, inner) +
          "L" +
          point(a, r) +
          "A" +
          r +
          " " +
          r +
          " 0 0 1 " +
          point(b, r) +
          "L" +
          point(b, inner) +
          "A" +
          inner +
          " " +
          inner +
          " 0 0 0 " +
          point(a, inner) +
          "Z";
        const icon = paths[item.key] || paths[item.icon];
        const label = item.short || item.label,
          max = items.length === 5 ? 9 : 11;
        return (
          <g
            key={item.key}
            role="button"
            aria-label={item.label}
            tabIndex={0}
            className="cursor-pointer focus-visible:brightness-125"
            onClick={() => choose(i)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                choose(i);
              }
            }}
            fill={active ? "#073e37" : "white"}
          >
            <path
              d={d}
              fill={active ? "#ffd266" : "#095b52"}
              stroke={active ? "#fff1c3" : "#b3d4ca"}
              strokeWidth="1.6"
              style={{ filter: active ? "drop-shadow(0 0 7px #ffc54d99)" : undefined }}
            />
            <g
              transform={"translate(" + x + " " + (y - (item.hint ? 9 : 0)) + ")"}
              pointerEvents="none"
              textAnchor="middle"
            >
              {icon ? (
                <path
                  d={icon}
                  transform="translate(-13 -22) scale(1.1)"
                  fill="none"
                  stroke={active ? "#073e37" : "white"}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : (
                <text fontSize="23" y="0">
                  {item.icon}
                </text>
              )}
              <text y="20" fontWeight="700" fontSize={label.length > 7 ? 13 : 15}>
                {label.length > max ? label.slice(0, max - 1) + "…" : label}
              </text>
              {item.hint && (
                <text y="37" fontSize="13">
                  {item.hint}
                </text>
              )}
            </g>
          </g>
        );
      })}
      {group && (
        <g
          role="button"
          tabIndex={0}
          aria-label="Back to actions"
          onClick={back}
          onKeyDown={(e) => {
            if (e.key === "Enter") back();
          }}
        >
          <path d="M123 200A77 77 0 0 1 277 200Z" fill="#06463e" />
          <text x="200" y="155" textAnchor="middle" fill="white" fontSize="15" fontWeight="bold">
            ← {group}
          </text>
        </g>
      )}
      {index >= 0 && (
        <circle
          cx={point((index + 0.5) * step, group ? 78 : 61)[0]}
          cy={point((index + 0.5) * step, group ? 78 : 61)[1]}
          r="6"
          fill="#ffd266"
          stroke="#fff4cf"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
