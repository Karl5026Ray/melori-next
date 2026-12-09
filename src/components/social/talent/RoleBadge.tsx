import { badgeSize, BADGE_ICON_MIN_AVATAR, roleColor, rolesOf } from "@/lib/creativeRoles";

/**
 * MM Talent corner badge(s) for a member picture.
 *
 * House rules (MM Talent design, 9 Dec 2026):
 *  - Bottom-right, always — never over the face.
 *  - Up to two roles; the second tucks in beside the first.
 *  - The ring matches the background behind the picture (`ring`), so the badge
 *    looks cut into the photo.
 *  - Below 48 px the icon drops out and only the colour dot stays.
 *
 * Render it inside a `relative` box the size of the avatar.
 */
export function RoleBadge({
  roles,
  avatarPx,
  ring = "#0A0A0A",
}: {
  roles: unknown;
  avatarPx: number;
  ring?: string;
}) {
  const list = rolesOf(roles);
  if (list.length === 0) return null;
  const size = badgeSize(avatarPx);
  const showIcon = avatarPx >= BADGE_ICON_MIN_AVATAR;
  const border = Math.max(2, Math.round(size * 0.09));
  const iconPx = Math.round(size * 0.48);
  const offset = -Math.max(2, Math.round(size * 0.08));

  return (
    <>
      {list
        .map((role, i) => (
          <span
            key={role.id}
            role="img"
            aria-label={role.label}
            title={role.label}
            data-testid={`role-badge-${role.id}`}
            className="absolute flex items-center justify-center rounded-full box-border"
            style={{
              width: size,
              height: size,
              right: offset + i * Math.round(size * 0.85),
              bottom: offset,
              background: roleColor(role),
              border: `${border}px solid ${ring}`,
              zIndex: 2 - i,
            }}
          >
            {showIcon && (
              <svg
                width={iconPx}
                height={iconPx}
                viewBox="0 0 24 24"
                fill="none"
                stroke="#0A0A0A"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={role.icon} />
              </svg>
            )}
          </span>
        ))
        .reverse()}
    </>
  );
}

/** Small inline icon for a role (pickers, chips, labels). */
export function RoleIcon({ roleId, px = 18 }: { roleId: string; px?: number }) {
  const role = rolesOf([roleId])[0];
  if (!role) return null;
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: px * 1.9, height: px * 1.9, background: roleColor(role) }}
    >
      <svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke="#0A0A0A" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <path d={role.icon} />
      </svg>
    </span>
  );
}
