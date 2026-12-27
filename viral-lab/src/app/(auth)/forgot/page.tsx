import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ForgotForm } from "@/components/forms/auth-form";
import { mailConfigured } from "@/server/mail";

export const metadata: Metadata = { title: "Recuperar acceso" };

export default function ForgotPage() {
  // Sin correo configurado el enlace nunca llegaría.
  if (!mailConfigured()) notFound();
  return <ForgotForm />;
}
