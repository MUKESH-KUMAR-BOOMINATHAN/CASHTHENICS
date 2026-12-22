import { Link } from "react-router-dom";
import { shortDate } from "../lib/format";
import { useWrappedIndex } from "../lib/queries";
import { Empty, PageHeader, Skeleton } from "../components/ui";

const GRADIENTS = [
  "linear-gradient(135deg,#0f5f56,#1f8a70)",
  "linear-gradient(135deg,#4b2a7b,#b04a8a)",
  "linear-gradient(135deg,#a2461f,#ef7d57)",
  "linear-gradient(135deg,#1d3f72,#3c7dd9)",
  "linear-gradient(135deg,#5b3a12,#c98a2b)",
  "linear-gradient(135deg,#2f4a1d,#6a9a3a)",
];

export default function Wrapped() {
  const { data, isLoading } = useWrappedIndex();
  if (isLoading || !data)
    return (
      <div className="px-4 pt-8">
        <Skeleton className="mb-4 h-10 w-40" />
        <Skeleton className="mb-3 h-44" />
        <Skeleton className="h-24" />
      </div>
    );

  const year = data.years[0];
  const current = data.months[0];
  if (!current) return <div className="px-4 pt-8"><Skeleton className="h-44" /></div>;
  const past = data.months.slice(1);
  const featured = past[0];
  const rest = data.latest_complete ? past.slice(1) : past; // the newest month is already the hero card

  return (
    <div>
      <PageHeader title="Wrapped" subtitle="Your money and habits, told as a story" />
      <div className="flex flex-col gap-4 px-4">
        {data.latest_complete && (
          <Link
            to={`/wrapped/month/${data.latest_complete}`}
            className="relative overflow-hidden rounded-[28px] p-6 text-white active:opacity-95"
            style={{ background: "linear-gradient(135deg,#f5b942,#ef7d57 50%,#b04a8a)" }}
          >
            <p className="text-sm font-semibold uppercase tracking-widest text-white/85">Ready to watch</p>
            <p className="mt-2 text-3xl font-extrabold leading-tight">{featured?.label}</p>
            <p className="mt-1 text-white/90">Your full month, wrapped.</p>
            <span className="mt-5 inline-flex min-h-11 items-center rounded-full bg-white px-5 font-bold text-[#7a2d4f]">▶ Play</span>
            <span aria-hidden className="pointer-events-none absolute -bottom-6 -right-4 text-[110px] leading-none opacity-25">🎁</span>
          </Link>
        )}

        <Link
          to={`/wrapped/month/${current.start}`}
          className="flex items-center gap-4 rounded-3xl bg-surface p-4 active:opacity-90"
        >
          <span className="grid h-14 w-14 place-items-center rounded-2xl text-2xl text-white" style={{ background: GRADIENTS[0] }} aria-hidden>
            ✨
          </span>
          <span className="flex-1">
            <span className="block font-bold">This month so far</span>
            <span className="text-sm text-muted">
              {shortDate(current.start)} – {shortDate(current.end)} · updates as you go
            </span>
          </span>
          <span aria-hidden className="text-xl text-faint">›</span>
        </Link>

        {year && (
          <Link
            to={`/wrapped/year/${year}`}
            className="relative overflow-hidden rounded-3xl p-5 text-white active:opacity-95"
            style={{ background: "linear-gradient(135deg,#17201e,#0f5f56)" }}
          >
            <p className="text-sm font-semibold uppercase tracking-widest text-white/75">Year in review</p>
            <p className="mt-1 text-2xl font-extrabold">Your {year}, wrapped</p>
            <p className="text-sm text-white/85">
              {new Date().getFullYear() === year && new Date().getMonth() < 11 ? "Watch it so far — the full story drops in December." : "Every month, every streak, one story."}
            </p>
          </Link>
        )}

        {rest.length > 0 && (
          <section>
            <h2 className="mb-2 mt-2 px-1 text-sm font-semibold text-muted">Past months</h2>
            <div className="grid grid-cols-2 gap-3">
              {rest.map((m, i) => (
                <Link
                  key={m.start}
                  to={`/wrapped/month/${m.start}`}
                  className="flex aspect-[4/5] flex-col justify-end rounded-3xl p-4 text-white active:opacity-90"
                  style={{ background: GRADIENTS[(i + 1) % GRADIENTS.length] }}
                >
                  <span className="text-lg font-extrabold leading-tight">{m.label}</span>
                  <span className="text-xs text-white/80">Tap to play</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {past.length === 0 && (
          <div className="rounded-3xl bg-surface p-4">
            <Empty
              emoji="🎁"
              title="Your first full Wrapped arrives next month"
              body={`When this budget month ends on ${shortDate(current.end)}, your complete story will be waiting here. Keep logging — the more you track, the better the story.`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
