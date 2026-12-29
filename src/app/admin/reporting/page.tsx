import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import AdminReportingClient from "@/components/admin/AdminReportingClient";

export default async function AdminReportingPage() {
  const session = await auth();
  const perms = session?.user?.permissions;
  if (
    !hasPermission(perms, "users:read") &&
    !hasPermission(perms, "audit:read")
  ) {
    redirect("/admin");
  }
  return <AdminReportingClient />;
}
