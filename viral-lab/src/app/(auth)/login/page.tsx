import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/forms/auth-form";
import { currentUser } from "@/server/auth";
import { mailConfigured } from "@/server/mail";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/dashboard");
  return <LoginForm canReset={mailConfigured()} />;
}
