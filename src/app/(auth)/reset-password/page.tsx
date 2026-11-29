import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/AuthForms";
import { FormMessage } from "@/components/forms/Field";
import { redirect } from "next/navigation";
import { isRecoverySession } from "@/lib/auth/recovery";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage() {
  const user = await getSessionUser();
  // Without the current password this page is for emailed reset links only;
  // a normal signed-in session changes its password on /account/password.
  if (user && !(await isRecoverySession(await createClient()))) redirect("/account/password");
  return (
    <AuthShell title="Choose a new password" intro={user ? `For ${user.email}.` : undefined}>
      {user ? (
        <ResetPasswordForm />
      ) : (
        <div className="space-y-4">
          <FormMessage tone="error">Your reset link has expired or was already used.</FormMessage>
          <Link href="/forgot-password" className="text-sm font-medium underline underline-offset-4">
            Request a new link
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
