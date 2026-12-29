import { requireAdminPage } from "@/lib/admin";
import { EmailTest } from "@/components/email-test";
import { PasswordForm } from "@/components/password-form";
import { appUrl, mailReady, ownerEmail } from "@/lib/mailer";
import { resetRecipient } from "@/lib/reset-recipient";

export const dynamic = "force-dynamic";

export default async function AdminPasswordPage() {
  const admin = await requireAdminPage();
  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Your password</h2>
        <p className="mt-1 text-sm text-slate-600">
          For {admin.email}.
        </p>
      </header>
      <PasswordForm email={admin.email} />
      <EmailTest ready={mailReady} to={ownerEmail} resetTo={resetRecipient(admin, ownerEmail) ?? ownerEmail} site={appUrl} />
    </div>
  );
}
