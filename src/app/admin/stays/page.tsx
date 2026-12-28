import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import AdminStaysClient from "@/components/admin/AdminStaysClient";

export default async function AdminStaysPage() {
  const session = await auth();
  if (!session?.user?.isAdmin) redirect("/portal");
  if (!hasPermission(session.user.permissions, "stays:read")) {
    redirect("/admin");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-semibold">
          Hotels and shortlets
        </h1>
        <p className="mt-1 text-sm text-muted max-w-2xl">
          Create main stay accounts, set commission, publish inventory, and review
          business bank or confidential updates.
        </p>
      </div>
      <AdminStaysClient />
    </div>
  );
}
