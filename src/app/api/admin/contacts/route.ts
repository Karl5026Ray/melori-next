import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, isAdminGuardFailure } from "@/lib/admin-panel";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/admin/contacts — Karl's email/SMS list (public.contact_signups):
// /books free-gift signups ("gift:<id>"), the contact form and the rest.
// ?format=csv downloads the list for any email tool.
// Same gate as /api/admin/feedback: profiles.role === 'admin'.

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  // Quote everything; neutralise spreadsheet formulas (CSV injection).
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (isAdminGuardFailure(admin)) return admin;

  const { data, error } = await getSupabaseAdmin()
    .from("contact_signups")
    .select("email, name, phone, source, consent_email, consent_sms, created_at")
    .order("created_at", { ascending: false })
    .limit(10000);
  if (error) {
    console.error("admin contacts load error:", error);
    return NextResponse.json({ error: "Could not load contacts." }, { status: 500 });
  }
  const rows = data ?? [];

  if (req.nextUrl.searchParams.get("format") === "csv") {
    const header = ["email", "name", "phone", "source", "consent_email", "consent_sms", "signed_up"];
    const lines = [header.join(",")].concat(
      rows.map((r) =>
        [r.email, r.name, r.phone, r.source, r.consent_email, r.consent_sms, r.created_at].map(csvCell).join(","),
      ),
    );
    return new NextResponse(lines.join("\n") + "\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="melori-contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({ items: rows });
}
