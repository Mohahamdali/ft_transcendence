import { Suspense } from "react";
import ResetPasswordForm from "./reset-password-form";

export const metadata = { title: "Reset password · Connecta" };

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
