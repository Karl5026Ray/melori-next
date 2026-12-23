// Search results cut a description off at about 160 characters. Trim at a
// sentence end when one lands late enough, otherwise at a word.
export function metaText(text: string, max = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (sentence >= 90) return cut.slice(0, sentence + 1);
  const word = t.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[\s,;:—–-]+$/, "");
  return `${word}…`;
}

/** Release and artist blurbs are often one short line; say what Melori is too. */
export function musicMetaText(text: string): string {
  const t = metaText(text);
  return t.length < 70
    ? `${t.replace(/[.\s]+$/, "")}. Independent music, free with a Melori account and no ads.`
    : t;
}
