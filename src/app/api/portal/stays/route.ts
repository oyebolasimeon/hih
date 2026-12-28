import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { listAccessibleStayIds } from "@/lib/stay-access";
import { serializeStayProperty } from "@/lib/stay-serialize";
import { StayProperty } from "@/models/StayProperty";
import { StayMember } from "@/models/StayMember";

export async function GET() {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  await connectDB();

  if (user.email) {
    await StayMember.updateMany(
      { email: user.email.toLowerCase(), status: "invited", userId: { $exists: false } },
      { userId: user.id, status: "active" }
    );
  }

  const ids = await listAccessibleStayIds(user.id);
  const rows = ids.length
    ? await StayProperty.find({ _id: { $in: ids } }).sort({ updatedAt: -1 })
    : [];
  return NextResponse.json({
    stays: rows.map((row) =>
      serializeStayProperty(row, {
        isOwner: String(row.ownerUserId) === user.id,
      })
    ),
  });
}
