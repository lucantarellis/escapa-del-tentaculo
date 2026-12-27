import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  ALERT_KIND_KEYS, CONTENT_CATEGORY_KEYS, GOAL_KEYS, MARKET_KEYS, SINGLE_PLATFORMS,
  type AlertKind, type ContentCategory, type Goal, type Market, type SinglePlatform,
} from "@/lib/domain";
import { db, schema } from "@/server/db";
import { DEFAULT_ALERTS } from "@/server/intelligence/alerts";

const { alertPreferences, creatorProfiles } = schema;
const list = <T extends string>(keys: T[]) => z.array(z.enum(keys as [T, ...T[]])).max(keys.length).transform((v) => [...new Set(v)]);
// Sin valores por defecto: en una actualización parcial, un default borraría lo que no se envió.
const text = (max: number) => z.string().trim().max(max, `Usá hasta ${max} caracteres.`);

export const profileSchema = z.object({
  niche: text(160), contentCategories: list<ContentCategory>(CONTENT_CATEGORY_KEYS), audience: text(400), goals: list<Goal>(GOAL_KEYS), visualStyle: text(400), tone: text(400),
  personality: text(400), preferences: text(600), writingRules: text(600), platforms: list<SinglePlatform>(SINGLE_PLATFORMS), market: z.enum(MARKET_KEYS as [Market, ...Market[]]),
});
export type ProfileInput = z.infer<typeof profileSchema>;

const EMPTY: ProfileInput = { niche: "", contentCategories: [], audience: "", goals: [], visualStyle: "", tone: "", personality: "", preferences: "", writingRules: "", platforms: [], market: "AR" };

export async function getProfile(userId: string) {
  const row = await db().query.creatorProfiles.findFirst({ where: eq(creatorProfiles.userId, userId) });
  if (!row) return { ...EMPTY, learnings: null, learningsUpdatedAt: null };
  const { userId: _userId, updatedAt: _updatedAt, ...profile } = row;
  return { ...profile, market: profile.market as Market };
}

export async function saveProfile(userId: string, input: Partial<ProfileInput>) {
  await db().insert(creatorProfiles).values({ userId, ...input }).onConflictDoUpdate({ target: creatorProfiles.userId, set: { ...input, updatedAt: new Date() } });
}

export const alertPreferencesSchema = z.object({ kinds: list<AlertKind>(ALERT_KIND_KEYS), platforms: list<SinglePlatform>(SINGLE_PLATFORMS), categories: list<ContentCategory>(CONTENT_CATEGORY_KEYS) });

export async function getAlertPreferences(userId: string) {
  const row = await db().query.alertPreferences.findFirst({ where: eq(alertPreferences.userId, userId) });
  return row ? { kinds: row.kinds, platforms: row.platforms, categories: row.categories } : { ...DEFAULT_ALERTS, categories: [] as ContentCategory[] };
}

export async function saveAlertPreferences(userId: string, input: z.infer<typeof alertPreferencesSchema>) {
  await db().insert(alertPreferences).values({ userId, ...input }).onConflictDoUpdate({ target: alertPreferences.userId, set: { ...input, updatedAt: new Date() } });
}
