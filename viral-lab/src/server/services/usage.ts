import { and, eq, gte, isNull, sql, sum } from "drizzle-orm";
import { CREDIT_COST, PLANS, planHas, type Feature, type PlanId, type UsageKind } from "@/lib/plans";
import { db, schema, type Executor, type Tx } from "@/server/db";
import { AppError } from "@/server/errors";

const { usageEvents, user } = schema;

function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

async function planOf(exec: Executor, userId: string): Promise<PlanId> {
  const [row] = await exec.select({ plan: user.plan }).from(user).where(eq(user.id, userId));
  return row?.plan ?? "free";
}

export async function usageSummary(userId: string, exec: Executor = db()) {
  const plan = PLANS[await planOf(exec, userId)];
  const [row] = await exec
    .select({ used: sum(usageEvents.credits).mapWith(Number) })
    .from(usageEvents)
    .where(and(eq(usageEvents.userId, userId), gte(usageEvents.createdAt, monthStart()), isNull(usageEvents.refundedAt)));
  const used = row?.used ?? 0;
  return { plan: plan.id, used, limit: plan.monthlyCredits, remaining: Math.max(0, plan.monthlyCredits - used) };
}

/** Descuenta créditos dentro de la transacción que crea el trabajo. El candado evita gastar dos veces el mismo saldo. */
export async function consumeCredits(tx: Tx, userId: string, kind: UsageKind, refId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`credits:${userId}`}))`);
  const cost = CREDIT_COST[kind];
  const summary = await usageSummary(userId, tx);
  if (summary.remaining < cost) {
    throw new AppError("no_credits", `Te quedan ${summary.remaining} créditos este mes y esta acción usa ${cost}. Se renuevan el primer día del mes.`, 402);
  }
  await tx.insert(usageEvents).values({ userId, kind, credits: cost, refId });
}

export async function refundCredits(refId: string, exec: Executor = db()) {
  await exec.update(usageEvents).set({ refundedAt: new Date() }).where(and(eq(usageEvents.refId, refId), isNull(usageEvents.refundedAt)));
}

export async function requireFeature(userId: string, feature: Feature, label: string) {
  if (!planHas(await planOf(db(), userId), feature)) {
    throw new AppError("plan_required", `${label} está disponible desde el plan ${feature === "reports" ? "Business" : "Pro"}.`, 403);
  }
}
