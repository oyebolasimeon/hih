import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAiMonthlyFee } from "@/lib/stay-settlement";
import { SiteSettings } from "@/models/SiteSettings";

export async function GET() {
  const { response } = await assertAdmin("stays:read");
  if (response) return response;
  await connectDB();
  return NextResponse.json({ stayAiMonthlyFee: await getStayAiMonthlyFee() });
}

const schema = z.object({
  stayAiMonthlyFee: z.number().min(0).max(10_000_000),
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
  await SiteSettings.findOneAndUpdate(
    { key: "global" },
    { stayAiMonthlyFee: parsed.data.stayAiMonthlyFee },
    { upsert: true }
  );
  return NextResponse.json({ stayAiMonthlyFee: parsed.data.stayAiMonthlyFee });
}
