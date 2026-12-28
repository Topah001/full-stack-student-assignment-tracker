import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ensureSeeded } from "@/db/seed";
import { getSessionUser } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  await ensureSeeded();
  const user = await getSessionUser();
  // Guests may continue: registering is how they keep their trial workspace.
  if (user && user.trialKind !== "guest") redirect("/dashboard");

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-12">
      <Suspense fallback={<div className="skeleton h-96 w-full max-w-md rounded-2xl" />}>
        <AuthForm mode="register" />
      </Suspense>
    </div>
  );
}
