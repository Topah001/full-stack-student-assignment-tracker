import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { ResetForm } from "@/components/reset-form";

export const metadata: Metadata = { title: "New password · StudyForge", robots: { index: false }, referrer: "no-referrer" };

export default function ResetPage() {
  return (
    <AuthCard title="Choose a new password" intro="Saving it signs you out on every device.">
      <ResetForm />
    </AuthCard>
  );
}
