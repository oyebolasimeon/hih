import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { getPendingCsatForUser } from "@/lib/csat";

export async function GET() {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  try {
    const csat = await getPendingCsatForUser(user.id);
    return NextResponse.json({ csat });
  } catch (err) {
    console.error("CSAT pending lookup failed:", err);
    return NextResponse.json({ csat: null });
  }
}
