import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAiMonthlyFee } from "@/lib/stay-settlement";
import { getStayVatPercent } from "@/lib/stay-ledger";
import { SiteSettings } from "@/models/SiteSettings";

export async function GET() {
  const { response } = await assertAdmin("stays:read");
  if (response) return response;
  await connectDB();
  return NextResponse.json({
    stayAiMonthlyFee: await getStayAiMonthlyFee(),
    stayVatPercent: await getStayVatPercent(),
  });
}

const schema = z.object({
  stayAiMonthlyFee: z.number().min(0).max(10_000_000).optional(),
  stayVatPercent: z.number().min(0).max(100).optional(),
});

export async function PATCH(req: Request) {
  const { response } = await assertAdmin("stays:write");
  if (response) return response;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid AI fee." }, { status: 400 });
  }
  await connectDB();
  const update: Record<string, number> = {};
  if (parsed.data.stayAiMonthlyFee != null) update.stayAiMonthlyFee = parsed.data.stayAiMonthlyFee;
  if (parsed.data.stayVatPercent != null) update.stayVatPercent = parsed.data.stayVatPercent;
  await SiteSettings.findOneAndUpdate({ key: "global" }, update, { upsert: true });
  return NextResponse.json({
    stayAiMonthlyFee: await getStayAiMonthlyFee(),
    stayVatPercent: await getStayVatPercent(),
  });
}
