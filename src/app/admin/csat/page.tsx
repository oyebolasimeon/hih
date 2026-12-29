import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import AdminCsatClient from "@/components/admin/AdminCsatClient";

export default async function AdminCsatPage() {
  const session = await auth();
  if (!hasPermission(session?.user?.permissions, "users:read")) {
    redirect("/admin");
  }
  return <AdminCsatClient canWrite={hasPermission(session?.user?.permissions, "users:write")} />;
}
