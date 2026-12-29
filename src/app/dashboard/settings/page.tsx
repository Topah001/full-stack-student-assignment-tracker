import { getSessionUser } from "@/lib/auth";
import { PasswordForm } from "@/components/password-form";
import { SettingsForm } from "@/components/settings-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings · StudyForge" };

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) return null;

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Settings</h2>
        <p className="mt-1 text-sm text-slate-600">Your account details and a quick tour of how the study engine works.</p>
      </header>
      <SettingsForm
        user={{ name: user.name, email: user.email, institution: user.institution, program: user.program }}
      />
      <PasswordForm email={user.email} guest={user.trialKind === "guest"} />
    </div>
  );
}
