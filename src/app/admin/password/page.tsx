import { requireAdminPage } from "@/lib/admin";
import { PasswordForm } from "@/components/password-form";

export const dynamic = "force-dynamic";

export default async function AdminPasswordPage() {
  const admin = await requireAdminPage();
  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Your password</h2>
        <p className="mt-1 text-sm text-slate-600">
          For {admin.email}. Keep the new one somewhere safe: there is no &quot;forgot password&quot; email yet.
        </p>
      </header>
      <PasswordForm email={admin.email} />
    </div>
  );
}
