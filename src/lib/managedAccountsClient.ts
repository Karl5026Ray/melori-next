"use client";

import { authFetch } from "@/lib/authClient";
import { clearAdminSessionCookie, endAnyHostedLiveRooms } from "@/lib/authSession";
import { enterSignedIn } from "@/lib/enterSignedIn";
import {
  clearManagerSession,
  readManagerSession,
  saveManagerSession,
} from "@/lib/managedAccounts";
import { supabase } from "@/lib/supabase";

/** Sign this browser in as an artist the member manages. Returns an error to show. */
export async function openManagedAccount(memberId: string, managerName: string): Promise<string> {
  const res = await authFetch("/api/my-artists/switch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ memberId }),
  });
  const body = (await res.json().catch(() => ({}))) as { tokenHash?: string; error?: string };
  if (!res.ok || !body.tokenHash) return body.error ?? "Could not open that account. Try again.";

  // Read AFTER the call above: authFetch may have rotated the refresh token.
  const { data } = await supabase.auth.getSession();
  const own = data.session;
  if (!own) return "Your sign-in expired. Sign in again.";
  const kept = saveManagerSession({
    userId: own.user.id,
    memberId,
    name: managerName,
    accessToken: own.access_token,
    refreshToken: own.refresh_token,
  });
  if (!kept) return "This browser won't save your place, so you couldn't get back. Try another browser.";

  // Same rule as signing out: never leave a live room without its host.
  await endAnyHostedLiveRooms();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: body.tokenHash,
    type: "magiclink",
  });
  if (error) {
    clearManagerSession();
    return "Could not open that account. Try again.";
  }
  // The artist must not carry the manager's admin cookie around.
  await clearAdminSessionCookie();
  enterSignedIn("/social/profile");
  return "";
}

/** Put the manager's own session back. */
export async function returnToManager(): Promise<void> {
  const saved = readManagerSession();
  if (!saved) return;
  await endAnyHostedLiveRooms();
  const { error } = await supabase.auth.setSession({
    access_token: saved.accessToken,
    refresh_token: saved.refreshToken,
  });
  clearManagerSession();
  if (error) {
    // The saved sign-in ran out. Leave the artist's account and ask for a
    // normal sign-in rather than stranding them there.
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    enterSignedIn("/social/auth?next=/my-artists");
    return;
  }
  enterSignedIn("/my-artists");
}
