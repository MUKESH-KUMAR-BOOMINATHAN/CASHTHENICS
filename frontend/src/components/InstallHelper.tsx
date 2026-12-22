import { useState, type ReactNode } from "react";
import { chromeIntentUrl, useInstall, type InstallMode } from "../lib/install";
import { useToast } from "./Toast";
import { Button, Card, CardTitle, Sheet } from "./ui";

/** Modes where a phone user should be nudged to install from Welcome and Home. */
const NUDGE: InstallMode[] = ["prompt", "android", "samsung", "ios", "in-app-android", "in-app-ios"];

/**
 * Small, dismissible "Install the app" card for Welcome and Home.
 * Shows a one-tap Install button where the browser allows it, and step-by-step help elsewhere.
 */
export function InstallNudge() {
  const { mode, dismissed, dismiss, promptInstall } = useInstall();
  const [helpOpen, setHelpOpen] = useState(false);
  const toast = useToast();
  if (dismissed || !NUDGE.includes(mode)) return null;

  const inApp = mode === "in-app-android" || mode === "in-app-ios";
  return (
    <>
      <Card className="relative">
        <button onClick={dismiss} aria-label="Hide install tip" className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-faint active:bg-surface-2">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="flex items-start gap-3 pr-10">
          <img src="/icon-192.png" alt="" width={44} height={44} className="shrink-0 rounded-xl" />
          <div className="min-w-0">
            <p className="font-semibold">{inApp ? "Open in your browser to install" : "Get the Cashthenics app"}</p>
            <p className="text-sm text-muted">
              {inApp
                ? "This screen is inside another app, which can't install apps."
                : "Free, no app store. Opens from your home screen and works offline."}
            </p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          {mode === "prompt" ? (
            <Button block onClick={() => runPrompt(promptInstall, toast, () => setHelpOpen(true))}>
              Install app
            </Button>
          ) : mode === "in-app-android" ? (
            <a href={chromeIntentUrl(location.href)} className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand px-4 font-semibold text-brand-ink">
              Open in Chrome
            </a>
          ) : (
            <Button block onClick={() => setHelpOpen(true)}>
              Show me how
            </Button>
          )}
          {inApp && (
            <Button variant="secondary" className="shrink-0" onClick={() => setHelpOpen(true)}>
              Help
            </Button>
          )}
        </div>
      </Card>
      <Sheet open={helpOpen} onClose={() => setHelpOpen(false)} title="Install Cashthenics">
        <InstallSteps mode={mode} />
        <Button variant="secondary" block className="mt-4" onClick={() => setHelpOpen(false)}>
          Done
        </Button>
      </Sheet>
    </>
  );
}

/** Always-available Settings entry: install button or the right steps for this device. */
export function InstallSettingsCard() {
  const { mode, promptInstall } = useInstall();
  const toast = useToast();
  return (
    <Card>
      <CardTitle>Install the app</CardTitle>
      {mode === "installed" ? (
        <p className="text-sm text-muted">✓ You're using the installed app. It updates by itself when we release changes.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {mode === "prompt" && (
            <Button block onClick={() => runPrompt(promptInstall, toast)}>
              Install app
            </Button>
          )}
          <InstallSteps mode={mode} />
        </div>
      )}
    </Card>
  );
}

async function runPrompt(
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">,
  toast: ReturnType<typeof useToast>,
  onUnavailable?: () => void,
) {
  const outcome = await promptInstall().catch(() => "unavailable" as const);
  if (outcome === "accepted") toast({ message: "Installing. Look for Cashthenics on your home screen." });
  else if (outcome === "unavailable") onUnavailable?.();
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-2 text-[15px]">
      {items.map((s, i) => (
        <li key={i} className="flex gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand">{i + 1}</span>
          <span className="pt-0.5">{s}</span>
        </li>
      ))}
    </ol>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">{children}</p>;
}

/** Copy-the-link fallback for in-app browsers, where the clipboard may also be blocked. */
function CopyLink() {
  const toast = useToast();
  const link = location.origin;
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 select-all truncate rounded-xl bg-surface-2 px-3 py-2 text-sm">{link}</code>
      <Button
        variant="secondary"
        className="shrink-0"
        onClick={() =>
          navigator.clipboard
            ?.writeText(link)
            .then(() => toast({ message: "Link copied. Paste it in your browser." }))
            .catch(() => toast({ message: "Couldn't copy. Press and hold the link to copy it." }))
        }
      >
        Copy
      </Button>
    </div>
  );
}

const B = ({ children }: { children: ReactNode }) => <strong className="font-semibold">{children}</strong>;

export function InstallSteps({ mode }: { mode: InstallMode }) {
  switch (mode) {
    case "prompt":
      return <p className="text-sm text-muted">Tap Install app above. Cashthenics then opens from your home screen like any other app.</p>;
    case "android":
      return (
        <div className="flex flex-col gap-3">
          <Steps
            items={[
              <>Tap <B>⋮</B> at the top right of Chrome.</>,
              <>Tap <B>Install app</B> or <B>Add to Home screen</B>.</>,
              <>Tap <B>Install</B>. The icon appears on your home screen.</>,
            ]}
          />
          <Note>
            No icon after installing? On <B>Xiaomi, Redmi, POCO, Vivo, Oppo, Realme or OnePlus</B> phones, open Settings → Apps → Chrome → Permissions and allow{" "}
            <B>Home screen shortcuts</B> (or Desktop shortcuts), then try again.
          </Note>
        </div>
      );
    case "samsung":
      return (
        <Steps
          items={[
            <>Tap <B>☰</B> at the bottom right.</>,
            <>Tap <B>Add page to</B>, then <B>Home screen</B>.</>,
            <>Tap <B>Add</B>.</>,
          ]}
        />
      );
    case "ios":
      return (
        <div className="flex flex-col gap-3">
          <Steps
            items={[
              <>Tap the <B>Share</B> button (the square with an arrow ⬆).</>,
              <>Scroll down and tap <B>Add to Home Screen</B>.</>,
              <>Tap <B>Add</B>.</>,
            ]}
          />
          <Note>Don't see Add to Home Screen? Open this page in <B>Safari</B> and try again.</Note>
        </div>
      );
    case "in-app-android":
      return (
        <div className="flex flex-col gap-3">
          <Steps
            items={[
              <>Tap <B>⋮</B> at the top right and choose <B>Open in Chrome</B> (or Open in browser).</>,
              <>Or copy this link and paste it into Chrome:</>,
            ]}
          />
          <CopyLink />
          <p className="text-sm text-muted">In Chrome, tap ⋮ → Install app.</p>
        </div>
      );
    case "in-app-ios":
      return (
        <div className="flex flex-col gap-3">
          <Steps
            items={[
              <>Tap <B>•••</B> or the compass icon and choose <B>Open in Safari</B>.</>,
              <>Or copy this link and paste it into Safari:</>,
            ]}
          />
          <CopyLink />
          <p className="text-sm text-muted">In Safari, tap Share → Add to Home Screen.</p>
        </div>
      );
    case "desktop":
      return (
        <p className="text-sm text-muted">
          In Chrome or Edge, click the install icon at the right end of the address bar, or open the menu (⋮ or ⋯) → <B>Apps</B> → <B>Install Cashthenics</B>. On a phone, open
          this site in Chrome (Android) or Safari (iPhone).
        </p>
      );
    case "installed":
      return <p className="text-sm text-muted">✓ Cashthenics is installed on this device.</p>;
  }
}
