import { eq } from "drizzle-orm";
import { ALERT_KIND_KEYS, SINGLE_PLATFORMS, type AlertKind, type ContentCategory, type SinglePlatform } from "@/lib/domain";
import { db, schema } from "@/server/db";

export interface Alert {
  kind: AlertKind;
  title: string;
  body: string;
  href: string;
  dedupeKey: string;
  /** Vacío: interesa a cualquier plataforma. */
  platforms: SinglePlatform[];
  /** Solo para tendencias: nichos donde se observó. */
  niches?: ContentCategory[];
  country?: string;
}

export interface Recipient { userId: string; kinds: AlertKind[]; platforms: SinglePlatform[]; categories: ContentCategory[]; market: string }

export const DEFAULT_ALERTS = { kinds: ALERT_KIND_KEYS, platforms: SINGLE_PLATFORMS };

/** Una alerta de tendencia solo sale si coincide con el nicho y el mercado de la persona. */
export function wantsAlert(r: Recipient, alert: Alert): boolean {
  if (!r.kinds.includes(alert.kind)) return false;
  if (alert.platforms.length && !alert.platforms.some((p) => r.platforms.includes(p))) return false;
  if (alert.niches) {
    if (!alert.niches.some((n) => r.categories.includes(n))) return false;
    if (alert.country && alert.country !== "GLOBAL" && alert.country !== r.market) return false;
  }
  return true;
}

async function recipients(): Promise<Recipient[]> {
  const rows = await db()
    .select({ userId: schema.user.id, prefs: schema.alertPreferences, profile: schema.creatorProfiles })
    .from(schema.user)
    .leftJoin(schema.alertPreferences, eq(schema.alertPreferences.userId, schema.user.id))
    .leftJoin(schema.creatorProfiles, eq(schema.creatorProfiles.userId, schema.user.id));
  return rows.map(({ userId, prefs, profile }) => ({
    userId,
    kinds: prefs?.kinds ?? DEFAULT_ALERTS.kinds,
    platforms: prefs?.platforms ?? DEFAULT_ALERTS.platforms,
    categories: prefs?.categories.length ? prefs.categories : profile?.contentCategories ?? [],
    market: profile?.market ?? "AR",
  }));
}

export async function sendAlerts(alerts: Alert[]): Promise<number> {
  if (!alerts.length) return 0;
  const people = await recipients();
  const rows = alerts.flatMap((alert) => people.filter((p) => wantsAlert(p, alert)).map((p) => ({
    userId: p.userId, kind: alert.kind, title: alert.title, body: alert.body, href: alert.href, dedupeKey: alert.dedupeKey,
  })));
  for (let i = 0; i < rows.length; i += 500) await db().insert(schema.notifications).values(rows.slice(i, i + 500)).onConflictDoNothing();
  return rows.length;
}
