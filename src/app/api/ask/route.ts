import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { dedupeFacts, safeFactUrl, validateQuestion, type BrainFact } from "@/lib/brain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/ask — "Ask Melori" (Melori Brain, Karl 18 Dec 2026).
//
// PUBLIC ON PURPOSE: it only ever returns VERIFIED facts, which are copies of
// what the site already shows signed out (artist pages, album pages,
// photography prices) plus facts Karl confirmed on /admin/brain. No paid AI:
// public.brain_search() ranks the facts in Postgres. Every question is logged
// (brain_log_question) so Karl sees what people ask and what had no answer.

export async function POST(req: NextRequest) {
  const rl = rateLimit(`ask:${clientIp(req)}`, 10, 1 / 3);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Slow down a little and try again." },
      { status: 429, headers: { "Retry-After": Math.ceil(rl.retryAfterMs / 1000).toString() } },
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = validateQuestion(body?.q);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const q = parsed.value;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc("brain_search", { p_query: q, p_limit: 8 });
  if (error) {
    console.error("brain_search failed:", error);
    return NextResponse.json({ error: "Melori couldn't look that up right now. Please try again." }, { status: 500 });
  }

  const facts = dedupeFacts((data ?? []) as BrainFact[], 3).map((f) => ({
    id: f.id,
    kind: f.kind,
    title: f.title,
    subject: f.subject,
    body: f.body,
    url: safeFactUrl(f.url),
    source_label: f.source_label,
    last_checked_at: f.last_checked_at,
  }));

  // Best effort: a logging failure never costs the visitor their answer.
  const { error: logError } = await supabase.rpc("brain_log_question", {
    p_question: q,
    p_answered: facts.length > 0,
  });
  if (logError) console.error("brain_log_question failed:", logError);

  return NextResponse.json({ q, facts });
}
