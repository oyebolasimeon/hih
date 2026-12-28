import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import {
  buildStayTrialBalance,
  buildStayVatReturn,
  ensureStayChartOfAccounts,
  getStayVatPercent,
} from "@/lib/stay-ledger";

type Ctx = { params: Promise<{ id: string }> };

function monthBounds(period?: string | null) {
  const now = period ? new Date(`${period}-01T00:00:00.000Z`) : new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
  return { start, end };
}

export async function GET(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_accounting") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const url = new URL(req.url);
  const { start, end } = monthBounds(url.searchParams.get("period"));
  const books = await buildStayTrialBalance(access.property.ownerProfileId);
  const vat = await buildStayVatReturn({
    ownerProfileId: access.property.ownerProfileId,
    propertyId: access.property._id,
    periodStart: start,
    periodEnd: end,
  });
  return NextResponse.json({
    periodStart: start,
    periodEnd: end,
    vatRate: await getStayVatPercent(),
    chartOfAccounts: await ensureStayChartOfAccounts(access.property.ownerProfileId),
    ...books,
    vatReturn: vat,
  });
}

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_accounting") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const { start, end } = monthBounds(body.period);
  const vat = await buildStayVatReturn({
    ownerProfileId: access.property.ownerProfileId,
    propertyId: access.property._id,
    periodStart: start,
    periodEnd: end,
  });
  vat.status = "filed";
  vat.filedAt = new Date();
  await vat.save();
  return NextResponse.json({ vatReturn: vat });
}