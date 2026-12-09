"use client";

// Claim your MM Talent badge: tap your badge -> pick up to 2 -> accept.
// Members are already in; the badge only shows what you do (Karl, 9 Dec 2026).

import Link from "next/link";
import { useEffect, useState } from "react";
import { authFetch } from "@/lib/authClient";
import { useAuth } from "@/components/social/providers/AuthProvider";
import { CREATIVE_ROLES, MAX_ROLES, roleById, roleColor } from "@/lib/creativeRoles";
import { RoleBadge, RoleIcon } from "@/components/social/talent/RoleBadge";

type Step = "start" | "pick" | "accept" | "done";

export default function ClaimBadge() {
  const { user, refreshUser } = useAuth();
  const [step, setStep] = useState<Step>("start");
  const [picked, setPicked] = useState<string[]>([]);
  const [hadBadge, setHadBadge] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Existing badge holders land on "pick" with their roles ticked.
  useEffect(() => {
    if (!user) return;
    authFetch("/api/social/talent/roles")
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j.roles) && j.roles.length) {
          setPicked(j.roles);
          setHadBadge(true);
          setStep("pick");
        }
      })
      .catch(() => {});
  }, [user]);

  const toggle = (id: string) =>
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const next = [...prev, id];
      return next.length > MAX_ROLES ? next.slice(1) : next;
    });

  const accept = () => save(picked);

  // Saves the given roles (an empty list removes the badge).
  const save = async (roles: string[]) => {
    setSaving(true);
    setError(null);
    try {
      const r = await authFetch("/api/social/talent/roles", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roles }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Could not save your badge");
      setPicked(j.roles);
      setHadBadge(j.roles.length > 0);
      setStep("done");
      refreshUser().catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-melori-muted">Sign in to claim your MM Talent badge.</p>
        <Link href="/social/auth" className="mt-6 inline-flex h-11 items-center rounded-full bg-[#FF7A1A] px-6 font-semibold text-black">
          Sign in
        </Link>
      </div>
    );
  }

  const showBadge = step === "accept" || step === "done";
  const names = picked.map((id) => roleById(id)?.label).filter(Boolean).join(" + ");
  const progress = { start: 0, pick: 1, accept: 2, done: 3 }[step];

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-6">
      <div className="flex items-center justify-between">
        <Link href="/social/talent" className="inline-flex h-11 items-center text-sm font-semibold text-melori-muted">
          ← MM Talent
        </Link>
        <div className="flex gap-1.5" aria-label={`Step ${progress} of 3`}>
          {[1, 2, 3].map((n) => (
            <span key={n} className="h-1 w-7 rounded-full" style={{ background: progress >= n ? "#FF7A1A" : "#2A2A2A" }} />
          ))}
        </div>
      </div>

      <div className="flex justify-center">
        <div className="relative h-36 w-36">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={user.avatar_url || "/favicon.png"} alt="" className="h-full w-full rounded-full object-cover" />
          {showBadge ? (
            <RoleBadge roles={picked} avatarPx={144} ring="#0A0A0A" />
          ) : (
            <button
              type="button"
              onClick={() => setStep("pick")}
              aria-label="Tap your badge to pick what you do"
              className="absolute -bottom-1 -right-1 flex h-[52px] w-[52px] items-center justify-center rounded-full border-[3px] border-dashed border-[#FF7A1A] bg-black text-3xl text-[#FF7A1A] shadow-[0_0_0_6px_rgba(255,122,26,0.18)]"
            >
              +
            </button>
          )}
        </div>
      </div>

      {step === "start" && (
        <div className="flex flex-col items-center gap-4 text-center">
          <h1 className="text-2xl font-bold">Tap your badge to join MM Talent</h1>
          <p className="max-w-xs text-sm text-melori-muted">
            Pick what you do. Your badge shows on your picture across Melori and opens The Drop, where you post songs,
            flyers and videos.
          </p>
          <button type="button" onClick={() => setStep("pick")} className="h-12 rounded-full bg-[#FF7A1A] px-7 font-semibold text-black">
            Choose my badge
          </button>
        </div>
      )}

      {step === "pick" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between">
            <h1 className="text-2xl font-bold">What do you do?</h1>
            <span className="text-xs text-melori-muted">Up to 2 · {picked.length} picked</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {CREATIVE_ROLES.map((r) => {
              const on = picked.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(r.id)}
                  className="flex h-[60px] items-center gap-2.5 rounded-2xl border-2 bg-melori-surface px-3 text-left text-sm font-semibold"
                  style={{ borderColor: on ? roleColor(r) : "#2A2A2A" }}
                >
                  <RoleIcon roleId={r.id} px={17} />
                  {r.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={() => setStep("accept")}
            className="h-12 rounded-full bg-[#FF7A1A] font-semibold text-black disabled:bg-melori-elevated disabled:text-melori-muted"
          >
            Continue
          </button>
          {hadBadge && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setPicked([]);
                save([]);
              }}
              className="h-11 text-sm text-melori-muted"
            >
              Remove my badge
            </button>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
      )}

      {step === "accept" && (
        <div className="flex flex-col gap-4 text-center">
          <h1 className="text-2xl font-bold">Accept your {names} badge</h1>
          <p className="text-sm text-melori-muted">
            Members are already in. Your badge just shows people what you do, on your profile, in chats, rooms and The
            Drop. Change it any time.
          </p>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="button" disabled={saving} onClick={accept} className="h-12 rounded-full bg-[#FF7A1A] font-semibold text-black disabled:opacity-60">
            {saving ? "Saving…" : "Accept badge"}
          </button>
          <button type="button" onClick={() => setStep("pick")} className="h-11 text-sm text-melori-muted">
            Change roles
          </button>
        </div>
      )}

      {step === "done" && (
        <div className="flex flex-col gap-3">
          <div className="text-center">
            <h1 className="text-2xl font-bold">{picked.length ? "You're in. The Drop is open." : "Badge cleared."}</h1>
            {names && <p className="mt-1 text-sm text-melori-muted">{names} · MM Talent</p>}
          </div>
          {picked.length > 0 &&
            (["song", "event", "video"] as const).map((k) => (
              <Link
                key={k}
                href={`/social/talent/drop?new=${k}`}
                className="flex h-[60px] items-center gap-3 rounded-2xl border border-melori-border bg-melori-surface px-4 font-semibold"
              >
                {k === "song" ? "Drop a new song" : k === "event" ? "Post an event flyer" : "Share a new video"}
              </Link>
            ))}
          <Link href="/social/talent" className="flex h-11 items-center justify-center text-sm text-melori-muted">
            Back to MM Talent
          </Link>
        </div>
      )}
    </div>
  );
}
