import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/auth/AuthForms";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Change password", robots: { index: false } };

export default async function AccountPasswordPage() {
  const user = await requireUser("/account/password");
  return (
    <section aria-labelledby="password-title">
      <h2 id="password-title" className="font-display text-2xl">
        Change password
      </h2>
      <p className="mt-2 max-w-md text-sm text-ink-soft">
        Enter your current password, then the new one twice. Other devices signed in to your account will be signed out.
      </p>
      <div className="mt-5">
        <ChangePasswordForm email={user.email} />
      </div>
    </section>
  );
}
