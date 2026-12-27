import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { clearLocalUserData, flushQueue } from "../lib/offline";
import { api, downloadFile, errorMessage, setAccessToken, signOut } from "../lib/api";
import { cleanAmountInput, plural, rupees, shortDate, toNum } from "../lib/format";
import { keys, lastSyncedAt, useMe, useRefreshAll } from "../lib/queries";
import { storageStatus, type StorageStatus } from "../lib/persist";
import { ordinal } from "./Onboarding";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, Card, CardTitle, Field, PageHeader, Sheet } from "../components/ui";
import { InstallSettingsCard } from "../components/InstallHelper";
import { WheelSettings } from "../components/WheelSettings";

export default function Settings() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { data: summary } = useQuery({
    queryKey: ["privacy-summary"],
    queryFn: () => api<{ expenses: number; habits: number; habit_checkins: number; goals: number; member_since: string }>("/privacy/summary"),
  });

  if (!me) return null;
  return (
    <div>
      <PageHeader
        title="Profile"
        subtitle={me.email}
        action={
          <button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/", { replace: true }))} className="min-h-11 shrink-0 px-2 font-semibold text-brand">
            Done
          </button>
        }
      />
      <div className="flex flex-col gap-4 px-4">
        <WheelSettings id={me.id} />
        <ButtonLink to="/wrapped" variant="secondary">View Wrapped and past recaps →</ButtonLink>
        <ProfileCard />

        <InstallSettingsCard />

        <OfflineCard />
        <Card>
          <CardTitle>Your data</CardTitle>
          {summary && (
            <p className="mb-4 text-sm text-muted">
              We store {plural(summary.expenses, "expense")}, {plural(summary.habits, "habit")} with {plural(summary.habit_checkins, "check-in")}, and{" "}
              {plural(summary.goals, "goal")} for you. Member since{" "}
              {shortDate(summary.member_since.slice(0, 10))}.
            </p>
          )}
          <div className="flex flex-col gap-2">
            <Button
              variant="secondary"
              block
              loading={exporting}
              onClick={async () => {
                setExporting(true);
                try {
                  await downloadFile("/privacy/export", "cashthenics-export.json");
                  toast({ message: "Your data was downloaded." });
                } catch (e) {
                  toast({ message: errorMessage(e) });
                } finally {
                  setExporting(false);
                }
              }}
            >
              ⬇ Download all my data
            </Button>
            <ButtonLink to="/privacy" variant="ghost" block>
              Read how we handle your data
            </ButtonLink>
          </div>
        </Card>

        <Card>
          <Button
            variant="secondary"
            block
            onClick={async () => {
              await flushQueue().catch(() => 0); // best effort: sync saved expenses before leaving
              await signOut().catch(() => setAccessToken(null));
              clearLocalUserData();
              queryClient.clear();
              navigate("/", { replace: true });
            }}
          >
            Sign out
          </Button>
          <button onClick={() => setDeleting(true)} className="mt-3 min-h-11 w-full text-sm font-semibold text-bad">
            Delete my account
          </button>
        </Card>
        <p className="pb-4 text-center text-xs text-faint">
          Cashthenics gives general guidance only. It is not financial, medical, or mental-health advice.
        </p>
      </div>
      <DeleteSheet open={deleting} onClose={() => setDeleting(false)} />
    </div>
  );
}

/** What is kept on this phone for offline use (spec R7), in plain words. */
function OfflineCard() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<StorageStatus | null>(null);
  useEffect(() => {
    void storageStatus().then(setStatus);
  }, []);
  const synced = lastSyncedAt(qc);
  const mb = status?.usageBytes != null ? (status.usageBytes / (1024 * 1024)).toFixed(1) : null;
  return (
    <Card>
      <CardTitle>Offline</CardTitle>
      <p className="text-sm text-muted">
        A copy of your numbers is kept on this phone, so you can see your month without internet. The real copy stays safe on our server, and signing out removes the
        copy from this phone.
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted">Last updated</dt>
        <dd>{synced ? new Date(synced).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Not yet"}</dd>
        <dt className="text-muted">Protected from clean-up</dt>
        <dd>{status?.persisted == null ? "Unknown" : status.persisted ? "Yes" : "Not yet. Installing the app usually turns this on."}</dd>
        {mb && (
          <>
            <dt className="text-muted">Space used</dt>
            <dd>{mb} MB</dd>
          </>
        )}
      </dl>
    </Card>
  );
}

function ProfileCard() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const refreshAll = useRefreshAll();
  const toast = useToast();
  const p = me!.profile;
  const z = (v: string) => (toNum(v) ? String(toNum(v)) : "");
  const [f, setF] = useState({
    display_name: p.display_name,
    monthly_salary: z(p.monthly_salary),
    salary_day: p.salary_day,
    rent: z(p.rent),
    mess_cost: z(p.mess_cost),
    other_fixed: z(p.other_fixed),
    savings_target: z(p.savings_target),
    refunds_reduce_spending: p.refunds_reduce_spending ?? true,
    day_end_hour: p.day_end_hour,
  });
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => setDirty(true), [f]);
  useEffect(() => setDirty(false), []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((cur) => ({ ...cur, [k]: k === "display_name" ? e.target.value : ["salary_day", "day_end_hour"].includes(k) ? Number(e.target.value) : cleanAmountInput(e.target.value) }));

  const spendable = toNum(f.monthly_salary) - toNum(f.rent) - toNum(f.mess_cost) - toNum(f.other_fixed) - toNum(f.savings_target);

  async function save() {
    setBusy(true);
    try {
      await api("/me/profile", {
        method: "PUT",
        body: {
          ...f,
          display_name: f.display_name.trim(),
          monthly_salary: f.monthly_salary || "0",
          rent: f.rent || "0",
          mess_cost: f.mess_cost || "0",
          other_fixed: f.other_fixed || "0",
          savings_target: f.savings_target || "0",
          timezone: p.timezone,
          onboarded: true,
        },
      });
      await qc.invalidateQueries({ queryKey: keys.me });
      await refreshAll();
      setDirty(false);
        toast({ message: "Your preferences are saved." });
    } catch (e) {
      toast({ message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardTitle>Profile and monthly plan</CardTitle>
      <div className="flex flex-col gap-4">
        <Field label="Name" value={f.display_name} maxLength={40} onChange={set("display_name")} />
        <Field label="Monthly salary (in hand)" prefix="₹" inputMode="decimal" value={f.monthly_salary} onChange={set("monthly_salary")} />
        <div>
          <label htmlFor="sday" className="mb-1.5 block text-sm font-medium text-muted">
            Salary day
          </label>
          <select id="sday" value={f.salary_day} onChange={set("salary_day")} className="min-h-13 w-full rounded-2xl border border-line bg-surface px-4">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {ordinal(d)} of every month
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rent" prefix="₹" inputMode="decimal" value={f.rent} onChange={set("rent")} />
          <Field label="Mess" prefix="₹" inputMode="decimal" value={f.mess_cost} onChange={set("mess_cost")} />
          <Field label="Other fixed" prefix="₹" inputMode="decimal" value={f.other_fixed} onChange={set("other_fixed")} />
          <Field label="Savings target" prefix="₹" inputMode="decimal" value={f.savings_target} onChange={set("savings_target")} />
        </div>
        <p className={`text-sm ${spendable < 0 ? "text-warn" : "text-muted"}`}>
          {spendable >= 0 ? `Free to spend each month: ${rupees(spendable)}` : "Fixed costs and savings are more than your salary."}
        </p>
        <div>
          <label htmlFor="refunds" className="mb-1.5 block text-sm font-medium text-muted">Refunds</label>
          <select id="refunds" value={f.refunds_reduce_spending ? "reduce" : "income"}
            onChange={e=>setF(cur=>({...cur,refunds_reduce_spending:e.target.value==="reduce"}))}
            className="min-h-13 w-full rounded-2xl border border-line bg-surface px-4">
            <option value="reduce">Reduce expenses</option>
            <option value="income">Count as income</option>
          </select>
          <p className="mt-2 text-sm text-muted">{f.refunds_reduce_spending
            ? "Refunds lower spending in the period received. Anything above spending counts as credit."
            : "Refunds add to credits. Spending stays at the original purchase amount."} This changes current and past reports. Your balance stays the same.</p>
        </div>
        <div>
          <label htmlFor="dayend" className="mb-1.5 block text-sm font-medium text-muted">
            My day ends at
          </label>
          <select id="dayend" value={f.day_end_hour} onChange={set("day_end_hour")} className="min-h-13 w-full rounded-2xl border border-line bg-surface px-4">
            {[0, 1, 2, 3, 4, 5, 6].map((h) => (
              <option key={h} value={h}>
                {h === 0 ? "Midnight" : `${h} AM`}
              </option>
            ))}
          </select>
          <p className="mt-1 text-sm text-faint">Habit check-ins before this time count for the day before. Good for night owls.</p>
        </div>
        <Button block loading={busy} disabled={!dirty} onClick={save}>
          Save changes
        </Button>
        <p className="text-xs text-faint">Salary and fixed cost changes apply from the current budget month.</p>
      </div>
    </Card>
  );
}

function DeleteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function confirmDelete() {
    setBusy(true);
    setError("");
    try {
      await api("/me", { method: "DELETE", body: { password } });
      setAccessToken(null);
      clearLocalUserData();
      queryClient.clear();
      navigate("/", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Delete account">
      <div className="flex flex-col gap-4">
        <p className="text-[15px]">
          This permanently deletes your account and <strong>everything</strong> in it: expenses, habits, goals, and Wrapped history. It can't be undone.
        </p>
        <p className="text-sm text-muted">Tip: download your data first from Settings if you'd like a copy.</p>
        <Field label="Enter your password to confirm" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
            {error}
          </p>
        )}
        <Button variant="danger" big block loading={busy} disabled={!password} onClick={confirmDelete}>
          Delete everything
        </Button>
        <Button variant="secondary" block onClick={onClose}>
          Keep my account
        </Button>
      </div>
    </Sheet>
  );
}
