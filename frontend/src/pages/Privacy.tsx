import { useNavigate } from "react-router-dom";

/** Plain-language privacy policy, readable in about three minutes (spec 11). */
export default function Privacy() {
  const navigate = useNavigate();
  return (
    <div className="safe-top mx-auto max-w-md px-5 pb-16">
      <button onClick={() => navigate(-1)} className="-ml-3 mt-3 grid h-12 w-12 place-items-center rounded-full active:bg-surface-2" aria-label="Back">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">Your data, in plain words</h1>
      <p className="mt-1 text-sm text-faint">Version 2026-12-v2 · draft, to be reviewed before public launch</p>

      <div className="mt-6">
        <PrivacyContent />
      </div>
    </div>
  );
}

export function PrivacyContent() {
  return (
    <div className="flex flex-col gap-6 text-[15px] leading-relaxed">
      <Section title="What we store">
        Your email, a scrambled (hashed) version of your password, your salary and fixed costs, your daily plan, the expenses, habits, and goals you add, and the
        date you agreed to this policy. We record when you subscribe or unsubscribe. We don't read your SMS, contacts, or bank accounts.
      </Section>
      <Section title="Why">
        We use your records to show you your budget, streaks, and Wrapped. We don't sell your data or show ads.
      </Section>
      <Section title="Email choices">
        Brevo delivers account verification emails. If you opt in, we may also use Brevo to send Cashthenics updates and habit challenges
        to your email address. We don't share your spending or habit records with Brevo. Turn updates off anytime in Profile.
        Verification emails are separate.
      </Section>
      <Section title="Who can see it">
        Only you, after signing in. Every record is tied to your account and the app checks that on every request. Our team does not browse
        user data.
      </Section>
      <Section title="AI features">
        This version has no AI features, so nothing you enter is sent to an AI provider. When we add them, each will have its own on/off switch
        and we'll tell you exactly what it sends before you use it.
      </Section>
      <Section title="Sharing your Wrapped">
        Share cards are created on your phone. Exact amounts are hidden unless you choose to show them. Nothing is posted anywhere unless you
        share it yourself.
      </Section>
      <Section title="Your controls">
        You can download everything we store from Settings at any time, and delete your account with your password. Deleting removes all your
        records immediately. Backups, once we run them, expire within 30 days.
      </Section>
      <Section title="Security">
        Connections are encrypted (HTTPS), passwords are hashed with Argon2, sessions expire, and failed sign-ins are rate-limited.
      </Section>
      <Section title="Not advice">
        Cashthenics gives general guidance to help you plan. It is not financial, medical, or mental-health advice. Habit targets are ones you
        choose yourself.
      </Section>
      <Section title="Who can use it">Adults aged 18 and over.</Section>
      <Section title="Changes">
        If this policy changes in a meaningful way, we'll ask you to agree again inside the app. Questions? Write to the team from the feedback
        link in the app.
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 text-lg font-bold">{title}</h2>
      <p className="text-muted">{children}</p>
    </section>
  );
}
