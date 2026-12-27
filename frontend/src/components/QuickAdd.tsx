import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { tap } from "../lib/haptics";
import { createHold } from "../lib/hold";
import { useAddExpense } from "./AddExpense";

export default function QuickAdd() {
  const dialog = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const { openAdd } = useAddExpense();
  function show() {
    tap(18);
    dialog.current?.showModal();
  }
  const [hold] = useState(() => createHold(show));
  useEffect(() => {
    window.addEventListener("blur", hold.cancel);
    return () => {
      hold.stop();
      window.removeEventListener("blur", hold.cancel);
    };
  }, [hold]);

  const actions = [
    { label: "Expense", hint: "Money you spent", icon: "↗", run: () => openAdd() },
    { label: "Credit", hint: "Money you received", icon: "↙", run: () => {
      navigate("/money?tab=credits");
      window.scrollTo(0, 0);
    } },
    { label: "Habit", hint: "Start tracking a routine", icon: "✓", run: () => navigate("/habits?add=1") },
  ];

  return (
    <div className="flex flex-1 flex-col items-center">
      <button
        aria-label="Add expense"
        title="Tap for expense or hold for more options"
        className="-mt-6 grid h-14 w-14 touch-manipulation select-none place-items-center rounded-full bg-brand text-brand-ink shadow-lg ring-4 ring-bg active:scale-95"
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          hold.start(e.clientX, e.clientY);
        }}
        onPointerMove={e => { if (e.isPrimary) hold.move(e.clientX, e.clientY); }}
        onPointerUp={hold.stop}
        onPointerCancel={hold.cancel}
        onLostPointerCapture={hold.stop}
        onContextMenu={e => e.preventDefault()}
        onClick={e => {
          if (hold.allowClick(e.detail)) {
            tap();
            openAdd();
          }
        }}
      >
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <button aria-haspopup="dialog" aria-label="More add options" onClick={show}
        className="min-h-6 w-full text-[11px] font-semibold text-brand">More ▴</button>
      <dialog ref={dialog} aria-labelledby="quick-title"
        className="fixed inset-x-0 bottom-24 top-auto mx-auto my-0 w-[90%] max-w-sm rounded-3xl bg-surface p-0 text-inherit shadow-xl backdrop:bg-black/45"
        onPointerDown={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="p-4">
          <div className="flex items-center justify-between pl-2">
            <h2 id="quick-title" className="text-lg font-bold">Quick add</h2>
            <button aria-label="Close" className="h-11 w-11 text-2xl text-muted" onClick={() => dialog.current?.close()}>×</button>
          </div>
          {actions.map(action => (
            <button key={action.label} onClick={() => {
              dialog.current?.close();
              tap();
              action.run();
            }} className="flex w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-brand-soft active:bg-brand-soft">
              <span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-brand-soft text-xl font-bold text-brand">{action.icon}</span>
              <span className="flex-1 font-semibold">{action.label}
                <span className="block text-sm font-normal text-muted">{action.hint}</span>
              </span>
              <span aria-hidden className="text-xl text-muted">›</span>
            </button>
          ))}
        </div>
      </dialog>
    </div>
  );
}
