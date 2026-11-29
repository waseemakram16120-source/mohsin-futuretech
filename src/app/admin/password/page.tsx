import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/ui";
import { ChangePasswordForm } from "@/components/auth/AuthForms";
import { requireAdmin } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Change password" };

export default async function AdminPasswordPage() {
  const admin = await requireAdmin("/admin/password");
  return (
    <div>
      <AdminPageHeader
        title="Change password"
        description="Enter your current password, then the new one twice. Your other devices will be signed out."
      />
      <ChangePasswordForm email={admin.email} />
    </div>
  );
}
