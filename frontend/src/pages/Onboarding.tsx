import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../lib/api";
import { cleanAmountInput, rupees, toNum } from "../lib/format";
import { keys } from "../lib/queries";
import type { Me } from "../lib/types";
import { Button, Chip, Field } from "../components/ui";
import { celebrate } from "../lib/haptics";

/** Three short steps to a first budget, under 3 minutes (spec 01). */
export default function Onboarding({ me }: { me: Me }) {
  const qc = useQueryClient();
  const p = me.profile;
  const z = (v: string) => (toNum(v) ? String(toNum(v)) : "");
  const [step, setStep] = useState(0);
  const [name, setName] = useState(p.display_name);
  const [salary, setSalary] = useState(z(p.monthly_salary));
  const [salaryDay, setSalaryDay] = useState(p.salary_day || 1);
  const [rent, setRent] = useState(z(p.rent));
  const [mess, setMess] = useState(z(p.mess_cost));
  const [other, setOther] = useState(z(p.other_fixed));
  const [savings, setSavings] = useState(z(p.savings_target));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fixed = toNum(rent) + toNum(mess) + toNum(other);
  const spendable = toNum(salary) - fixed - toNum(savings);
  const perDay = spendable > 0 ? spendable / 30 : 0;

  async function finish() {
    setBusy(true);
    setError("");
    try {
      await api("/me/profile", {
        method: "PUT",
        body: {
          display_name: name.trim(),
          monthly_salary: salary || "0",
          salary_day: salaryDay,
          rent: rent || "0",
          mess_cost: mess || "0",
          other_fixed: other || "0",
          savings_target: savings || "0",
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
          day_end_hour: 4,
          onboarded: true,
        },
      });
      celebrate();
      await qc.invalidateQueries({ queryKey: keys.me });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  const money = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(cleanAmountInput(e.target.value));

  const steps = [
    {
      title: "Hi! What should we call you?",
      sub: "And what lands in your account each month.",
      body: (
        <>
          <Field label="Your first name" autoComplete="given-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Asha" />
          <Field
            label="Monthly salary or stipend (in hand)"
            prefix="₹"
            inputMode="decimal"
            value={salary}
            onChange={money(setSalary)}
            placeholder="30,000"
            hint="Student or between jobs? Enter what you get each month, even ₹0."
          />
          <div>
            <p className="mb-2 text-sm font-medium text-muted">Which day does it arrive?</p>
            <div className="flex flex-wrap gap-2">
              {[1, 5, 7, 10, 25, 28, 30].map((d) => (
                <Chip key={d} selected={salaryDay === d} onClick={() => setSalaryDay(d)}>
                  {ordinal(d)}
                </Chip>
              ))}
              <label className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm">
                Other
                <select
                  aria-label="Salary day"
                  value={salaryDay}
                  onChange={(e) => setSalaryDay(Number(e.target.value))}
                  className="bg-transparent font-semibold outline-none"
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mt-2 text-sm text-faint">Your budget month will start on this day, not on the 1st.</p>
          </div>
        </>
      ),
    },
    {
      title: "Your fixed costs",
      sub: "Things you pay every month no matter what. We'll set these aside first.",
      body: (
        <>
          <Field label="PG rent" prefix="₹" inputMode="decimal" value={rent} onChange={money(setRent)} placeholder="8,000" />
          <Field label="Mess or food plan" prefix="₹" inputMode="decimal" value={mess} onChange={money(setMess)} placeholder="3,000" hint="Leave empty if food is included in rent." />
          <Field label="Other fixed costs" prefix="₹" inputMode="decimal" value={other} onChange={money(setOther)} placeholder="1,000" hint="Wi-Fi, phone plan, EMI, gym, subscriptions." />
        </>
      ),
    },
    {
      title: "Pay yourself first",
      sub: "How much do you want to save each month? Even a small amount builds the habit.",
      body: (
        <>
          <Field label="Monthly savings target" prefix="₹" inputMode="decimal" value={savings} onChange={money(setSavings)} placeholder="3,000" />
          {toNum(salary) > 0 && (
            <div className="flex flex-wrap gap-2">
              {[10, 15, 20].map((pct) => {
                const v = String(Math.round((toNum(salary) * pct) / 100 / 100) * 100);
                return (
                  <Chip key={pct} selected={savings === v} onClick={() => setSavings(v)}>
                    {pct}% · {rupees(v)}
                  </Chip>
                );
              })}
            </div>
          )}
          <div className="rounded-3xl bg-brand-soft p-5">
            <p className="text-sm text-muted">Your month at a glance</p>
            <dl className="mt-3 space-y-1.5 text-[15px]">
              <Row k="Salary" v={rupees(salary || 0)} />
              <Row k="Fixed costs" v={`− ${rupees(fixed)}`} />
              <Row k="Savings" v={`− ${rupees(savings || 0)}`} />
              <div className="my-2 border-t border-line" />
              <Row k="Free to spend" v={rupees(Math.max(spendable, 0))} strong />
            </dl>
            <p className="mt-3 text-sm text-muted">
              {toNum(salary) === 0
                ? "No salary entered yet. You can still track spending, and add it later in Settings."
                : spendable > 0
                  ? `That's about ${rupees(Math.floor(perDay))} a day. Very doable.`
                  : "Your fixed costs and savings are more than your salary. Try a smaller savings target for now — you can change it any time."}
            </p>
          </div>
        </>
      ),
    },
  ];

  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-6">
      <div className="mt-5 flex gap-1.5" aria-label={`Step ${step + 1} of ${steps.length}`}>
        {steps.map((_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-brand" : "bg-surface-2"}`} />
        ))}
      </div>
      <h1 className="mt-7 text-[28px] font-extrabold leading-tight tracking-tight">{s.title}</h1>
      <p className="mt-1 text-muted">{s.sub}</p>
      <div key={step} className="anim-fade mt-6 flex flex-1 flex-col gap-5">
        {s.body}
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          {error}
        </p>
      )}
      <div className="mt-6 flex gap-3">
        {step > 0 && (
          <Button variant="secondary" big className="shrink-0 !px-5" onClick={() => setStep(step - 1)}>
            Back
          </Button>
        )}
        <Button big block className="!px-4 whitespace-nowrap" loading={busy} onClick={() => (last ? finish() : setStep(step + 1))}>
          {last ? "Start my month" : "Continue"}
        </Button>
      </div>
      {!last && (
        <button onClick={() => setStep(step + 1)} className="mt-3 min-h-11 text-sm font-semibold text-muted">
          Skip for now
        </button>
      )}
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "text-lg font-bold" : ""}`}>
      <dt className={strong ? "" : "text-muted"}>{k}</dt>
      <dd className="num">{v}</dd>
    </div>
  );
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
