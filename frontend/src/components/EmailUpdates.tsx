import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../lib/api";
import { keys, useMe } from "../lib/queries";
import type { Me } from "../lib/types";
import { useToast } from "./Toast";
import { Button, Card, CardTitle } from "./ui";

export function EmailUpdates({ invite = false }: { invite?: boolean }) {
  const { data: me } = useMe();
  const cache = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const key = "ct:updates-dismissed:" + me?.id;
  const [hidden, setHidden] = useState(() => {
    try { return Boolean(localStorage.getItem(key)); } catch { return false; }
  });
  if (!me || typeof me.email_updates !== "boolean" || (invite && (hidden || !me.show_email_invite))) return null;
  const enabled = me.email_updates;

  async function save() {
    setBusy(true);
    try {
      const result = await api<Me>("/me/email-updates", { method: "PUT", body: { enabled: !enabled } });
      await cache.cancelQueries({ queryKey: keys.me });
      cache.setQueryData<Me>(keys.me, old => old?.id === result.id
        ? { ...old, email_updates: result.email_updates, show_email_invite: result.show_email_invite }
        : old);
      toast({ message: result.email_updates ? "Email updates are on." : "Email updates are off." });
    } catch (err) {
      toast({ message: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardTitle>{invite ? "One chai, one habit, seven days" : "Email updates"}</CardTitle>
      {invite && <p className="mb-2">Try logging one expense and one habit each day this week. Miss a day? Just pick up tomorrow.</p>}
      <p className="mb-3 text-sm text-muted">
        {invite ? "Want more ideas? " : enabled ? "On. " : "Off. "}
        Get occasional Cashthenics updates and habit challenges by email via Brevo.
        {invite ? " Turn off anytime in Profile." : " Verification emails stay separate."}
      </p>
      <Button block loading={busy} variant={enabled ? "secondary" : "primary"} onClick={save}>
        {enabled ? "Turn off email updates" : "Email me updates"}
      </Button>
      {invite && <Button block disabled={busy} variant="ghost" onClick={() => {
        setHidden(true);
        try { localStorage.setItem(key, "1"); } catch { /* Dismiss for this visit. */ }
      }}>No thanks</Button>}
    </Card>
  );
}
