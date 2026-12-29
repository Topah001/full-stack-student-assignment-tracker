import { AuthCard } from "@/components/auth-card";
import { ForgotForm } from "@/components/forgot-form";
import { mailReady } from "@/lib/mailer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Forgot password · StudyForge" };

export default function ForgotPage() {
  return mailReady ? (
    <AuthCard title="Forgot your password?" intro="Enter your email and we'll send you a link to choose a new one.">
      <ForgotForm />
    </AuthCard>
  ) : (
    <AuthCard title="Forgot your password?" intro="Reset emails are not set up on this site yet. Please ask the person who runs it for help.">
      {null}
    </AuthCard>
  );
}
