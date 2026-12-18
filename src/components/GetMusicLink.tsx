// "Get the album" — the store link on an album page (migration 119).
//
// Karl's rule from /books holds: words, but no store branding on the page.
// The accessible name still says the link leaves Melori. Only https links
// render; anything else is treated as no link.

export function safeBuyUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export default function GetMusicLink({
  url,
  title,
  label = "Get the album",
}: {
  url: string | null | undefined;
  title: string;
  label?: string;
}) {
  const href = safeBuyUrl(url);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label}: buy ${title} (opens the store in a new tab)`}
      className="mt-3 inline-flex items-center justify-center rounded-md border border-brand-primary px-4 py-2 text-sm font-semibold text-brand-primary transition-colors hover:bg-brand-primary hover:text-white"
    >
      {label}
    </a>
  );
}
