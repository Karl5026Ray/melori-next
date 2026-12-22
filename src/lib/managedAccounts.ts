// My Artists: open an artist account you run without knowing its password.
//
// Karl signs in once, as himself. /api/my-artists/switch checks the
// managed_accounts row and hands back a one-time token; the browser trades it
// for a REAL session on the artist's account. Every page then works exactly as
// if the artist had signed in, so nothing else in the app needs to know.
//
// Going back is deliberately NOT a server route. An endpoint that turned an
// artist session into the manager's would let anyone who got into an artist
// account become an admin. Instead the manager's own session waits in this
// browser (the same place, and the same trust, as the session itself) and is
// put back from here.
//
// Pure apart from the storage helpers, so tsx tests can load it.

export const MANAGER_SESSION_KEY = "melori:manager-session";

export interface ManagerSession {
  userId: string;
  /** The artist account this session was set aside for. */
  memberId: string;
  name: string;
  accessToken: string;
  refreshToken: string;
}

export function parseManagerSession(raw: string | null | undefined): ManagerSession | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ManagerSession> | null;
    if (!v || typeof v !== "object") return null;
    const { userId, memberId, name, accessToken, refreshToken } = v;
    if (![userId, memberId, accessToken, refreshToken].every((s) => typeof s === "string" && s)) return null;
    return {
      userId: userId as string,
      memberId: memberId as string,
      name: typeof name === "string" && name ? name : "my account",
      accessToken: accessToken as string,
      refreshToken: refreshToken as string,
    };
  } catch {
    return null;
  }
}

/** Is this browser inside the managed account the session was set aside for?
 *  Anyone else signing in here must never be offered "Back to Karl". */
export function isManaging(saved: ManagerSession | null, currentUserId: string | null | undefined): boolean {
  return Boolean(saved && currentUserId && saved.memberId === currentUserId);
}

export function readManagerSession(): ManagerSession | null {
  if (typeof window === "undefined") return null;
  try {
    return parseManagerSession(window.localStorage.getItem(MANAGER_SESSION_KEY));
  } catch {
    return null;
  }
}

/** Returns false when the browser would not keep it; the caller must not switch. */
export function saveManagerSession(value: ManagerSession): boolean {
  try {
    window.localStorage.setItem(MANAGER_SESSION_KEY, JSON.stringify(value));
    return readManagerSession() !== null;
  } catch {
    return false;
  }
}

export function clearManagerSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(MANAGER_SESSION_KEY);
  } catch {
    /* nothing to clear */
  }
}

/** "Jade" -> "jade", "Gloria Joy Rivers" -> "gloriajoyrivers". */
export function artistHandle(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
}

/**
 * A sign-in address for a new artist that lands in the manager's own Gmail
 * (karl@gmail.com -> karl+jade@gmail.com). Only Gmail is certain to deliver
 * "+" addresses, so any other provider returns null.
 */
export function artistEmail(managerEmail: string | null | undefined, handle: string): string | null {
  const m = /^([^@\s+]+)(?:\+[^@\s]*)?@(gmail\.com|googlemail\.com)$/i.exec(managerEmail ?? "");
  if (!m || !handle) return null;
  return `${m[1]}+${handle}@${m[2]}`.toLowerCase();
}
