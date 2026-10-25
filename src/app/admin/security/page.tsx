import { requireAdminPage } from "@/lib/admin";
import { securitySnapshot } from "@/lib/security-events";
import { AdminSecurity } from "@/components/admin-security";

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  await requireAdminPage();
  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Security monitor</h2>
        <p className="mt-1 text-sm text-slate-600">
          A live view of the protections running in front of the app: flood limits, exploit-probe blocking, anti-forgery
          checks and account lockouts. Lift a ban or unlock an account if a real student gets caught.
        </p>
      </header>
      <AdminSecurity initial={securitySnapshot()} />
    </div>
  );
}
