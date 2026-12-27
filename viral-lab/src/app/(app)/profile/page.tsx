import type { Metadata } from "next";
import { ProfileForm } from "@/components/profile/profile-form";
import { PageHeader } from "@/components/ui/display";
import { ScoreBar } from "@/components/video/score";
import { plural, timeAgo } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Mi perfil creativo" };

export default async function ProfilePage() {
  const user = await requireUser();
  const { learnings, learningsUpdatedAt, market: _market, ...values } = await getProfile(user.id);
  return (
    <>
      <PageHeader title="Mi perfil creativo" lead="Cuanto mejor te conozca el laboratorio, menos genéricas son las recomendaciones. Lo que escribas acá entra en cada análisis y en cada herramienta del optimizador." />
      <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_300px]">
        <ProfileForm initial={values} />
        <aside className="lg:sticky lg:top-10">
          <h2 className="text-[19px] font-semibold">Lo que aprendió de tus videos</h2>
          {!learnings?.analyses ? <p className="mt-3 text-sm text-muted">Con los primeros análisis va a aparecer acá qué te sale mejor y qué se repite. También se usa para personalizar las recomendaciones.</p> : (
            <div className="mt-1">
              <p className="text-[13px] text-faint">Calculado sobre {plural(learnings.analyses, "análisis", "análisis")}{learningsUpdatedAt && `, ${timeAgo(learningsUpdatedAt)}`}.</p>
              {!learnings.strongest.length && !learnings.patterns.length && <p className="mt-3 text-sm text-muted">Con más videos van a aparecer acá tus puntos fuertes y lo que se repite.</p>}
              {learnings.strongest.length > 0 && <List title="Donde sos más fuerte" items={learnings.strongest} />}
              {learnings.weakest.length > 0 && <List title="Donde más podés crecer" items={learnings.weakest} />}
              {learnings.patterns.length > 0 && <div className="mt-7"><h3 className="mb-2 font-sans text-sm font-medium">Patrones</h3><ul className="space-y-3 text-sm">{learnings.patterns.map((p) => <li key={p.id} className="border-l-2 border-lilac pl-3">{p.text}<span className="mt-0.5 block text-[13px] text-faint">{p.basis}</span></li>)}</ul></div>}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

const List = ({ title, items }: { title: string; items: { key: string; label: string; average: number }[] }) => (
  <div className="mt-7"><h3 className="mb-3 font-sans text-sm font-medium">{title}</h3><ul className="space-y-3">{items.map((i) => <li key={i.key}><div className="mb-1 flex justify-between text-sm"><span>{i.label}</span><span className="tabular-nums">{i.average}</span></div><ScoreBar score={i.average} /></li>)}</ul></div>
);
