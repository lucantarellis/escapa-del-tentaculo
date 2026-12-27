import { SearchX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/display";

export default function NotFound() {
  return <EmptyState icon={SearchX} title="No encontramos lo que buscabas" action={<Button asChild><Link href="/videos">Ir a la biblioteca</Link></Button>}>Puede que se haya borrado o que el enlace sea de otra cuenta.</EmptyState>;
}
