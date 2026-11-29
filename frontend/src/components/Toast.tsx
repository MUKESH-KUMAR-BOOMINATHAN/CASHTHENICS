import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

interface ToastOptions {
  message: string;
  action?: { label: string; onClick: () => void };
  duration?: number;
  tone?: "default" | "good" | "warn";
}

const ToastCtx = createContext<(t: ToastOptions) => void>(() => {});

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback((t: ToastOptions) => {
    window.clearTimeout(timer.current);
    const id = Date.now();
    setToast({ ...t, id });
    timer.current = window.setTimeout(() => setToast((cur) => (cur?.id === id ? null : cur)), t.duration ?? 3200);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4">
        {toast && (
          <div
            key={toast.id}
            className="anim-pop pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-[#17201e] px-4 py-3 text-[15px] text-white shadow-lg dark:bg-[#ecf2f0] dark:text-[#17201e]"
          >
            <span className="flex-1">{toast.message}</span>
            {toast.action && (
              <button
                className="min-h-10 rounded-xl px-3 font-bold text-accent active:bg-white/10"
                onClick={() => {
                  toast.action!.onClick();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}
