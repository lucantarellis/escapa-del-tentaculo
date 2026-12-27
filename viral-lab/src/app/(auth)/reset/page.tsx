import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResetForm } from "@/components/forms/auth-form";

export const metadata: Metadata = { title: "Nueva contraseña", referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token) redirect("/forgot");
  return <ResetForm token={token} />;
}
