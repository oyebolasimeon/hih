import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { getStayAiMonthlyFee } from "@/lib/stay-settlement";
import { stayAiIsActive } from "@/lib/stay-fees";
import { paystackInitialize } from "@/lib/paystack";
import { getAppBaseUrl } from "@/lib/app-url";
import { Payment } from "@/models/Payment";
import { User } from "@/models/User";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access) return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  return NextResponse.json({
    active: stayAiIsActive(access.property),
    until: access.property.aiSupportUntil || null,
    monthlyFee: await getStayAiMonthlyFee(),
  });
}

export async function POST(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_ai") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const dbUser = await User.findById(user.id).select("email").lean();
  const email = dbUser?.email || user.email;
  if (!email) {
    return NextResponse.json({ error: "Account email required." }, { status: 400 });
  }

  const amount = await getStayAiMonthlyFee();
  const reference = `hih_${randomBytes(12).toString("hex")}`;
  const payment = await Payment.create({
    stayPropertyId: access.property._id,
    payerUserId: user.id,
    payerProfileId: access.property.ownerProfileId,
    amount,
    currency: "NGN",
    status: "pending",
    provider: "paystack",
    purpose: "stay_ai",
    source: "paystack",
    providerRef: reference,
  });

  const init = await paystackInitialize({
    email,
    amountKobo: Math.round(amount * 100),
    reference,
    callbackUrl: `${getAppBaseUrl()}/portal/stays?ai=1`,
    metadata: {
      paymentId: String(payment._id),
      stayPropertyId: String(access.property._id),
    },
  });

  return NextResponse.json({
    authorizationUrl: init.authorization_url,
    reference,
    amount,
  });
}
