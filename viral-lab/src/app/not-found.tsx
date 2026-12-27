import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6">
      <Logo />
      <h1 className="text-2xl font-semibold">Esta página no existe</h1>
      <p className="text-muted">Revisá la dirección o volvé al inicio.</p>
      <Button asChild className="self-start"><Link href="/">Ir al inicio</Link></Button>
    </main>
  );
}
