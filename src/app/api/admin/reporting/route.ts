import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/api-auth";
import { buildAdminReport } from "@/lib/admin-reporting";
import { hasPermission } from "@/lib/rbac";

export async function GET(request: Request) {
  const { user, response } = await assertAdmin();
  if (response) return response;
  if (
    !hasPermission(user?.permissions, "users:read") &&
    !hasPermission(user?.permissions, "audit:read")
  ) {
    return NextResponse.json(
      { error: "You do not have permission for this action." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") || "24h";
  const report = await buildAdminReport(range);
  return NextResponse.json(report);
}
