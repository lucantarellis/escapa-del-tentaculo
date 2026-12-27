import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignupForm } from "@/components/forms/auth-form";
import { currentUser } from "@/server/auth";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function SignupPage() {
  if (await currentUser()) redirect("/dashboard");
  return <SignupForm />;
}
