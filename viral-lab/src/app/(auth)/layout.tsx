import Link from "next/link";
import { Logo } from "@/components/shell/logo";

export const dynamic = "force-dynamic";

const QUESTIONS = ["Qué tan bueno es mi video?", "Qué funciona y qué lo perjudica?", "En qué momento pierde fuerza?", "Qué tengo que modificar?", "Cómo lo optimizo antes de publicarlo?"];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="self-start rounded-md"><Logo tagline /></Link>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</main>
      </div>
      <aside className="hidden border-l bg-surface px-16 lg:flex lg:flex-col lg:justify-center">
        <p className="text-sm text-faint">Cinco preguntas antes de publicar</p>
        <ul className="mt-6">{QUESTIONS.map((q) => <li key={q} className="border-t py-5 font-display text-[22px] leading-snug font-medium tracking-tight last:border-b">{q}</li>)}</ul>
        <Link href="/demo" className="mt-8 self-start text-sm text-accent-ink underline-offset-4 hover:underline">Ver un análisis de ejemplo</Link>
      </aside>
    </div>
  );
}
