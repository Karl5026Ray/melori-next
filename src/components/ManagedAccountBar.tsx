"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { clearManagerSession, isManaging, readManagerSession } from "@/lib/managedAccounts";
import { returnToManager } from "@/lib/managedAccountsClient";

// Shown on every page while a manager is inside an artist's account, so nobody
// posts as SHADAI thinking they are Karl. Renders nothing for everyone else.
export default function ManagedAccountBar() {
  const [state, setState] = useState<{ artist: string; manager: string } | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const saved = readManagerSession();
    if (!saved) return;
    let active = true;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!isManaging(saved, user?.id)) {
        // Signed out, or signed in as someone else: drop the saved session.
        clearManagerSession();
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name, username")
        .eq("id", user!.id)
        .maybeSingle();
      if (active) {
        setState({
          artist: profile?.display_name || profile?.username || "this artist",
          manager: saved.name,
        });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!state) return null;
  return (
    <div
      role="status"
      data-testid="managed-account-bar"
      className="flex items-center justify-between gap-3 bg-brand-primary px-4 py-2 text-sm font-semibold text-black"
    >
      <span className="min-w-0 truncate">You&apos;re on {state.artist}&apos;s account</span>
      <button
        type="button"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          void returnToManager();
        }}
        className="min-h-9 shrink-0 rounded-full bg-black px-4 text-white disabled:opacity-60"
      >
        {leaving ? "One second…" : `Back to ${state.manager}`}
      </button>
    </div>
  );
}
