import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/server/db";

const { notifications } = schema;
type NewNotification = Pick<typeof notifications.$inferInsert, "kind" | "title" | "body" | "href" | "dedupeKey">;

export async function notify(userId: string, n: NewNotification) {
  await db().insert(notifications).values({ userId, ...n }).onConflictDoNothing();
}

export async function listNotifications(userId: string, limit = 30) {
  const [items, [unread]] = await Promise.all([
    db().query.notifications.findMany({ where: eq(notifications.userId, userId), orderBy: desc(notifications.createdAt), limit }),
    db().select({ n: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
  ]);
  return { items, unread: unread.n };
}

export async function markAllRead(userId: string) {
  await db().update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}

export async function notifyAdmins(n: NewNotification) {
  const admins = await db().query.user.findMany({ where: eq(schema.user.role, "admin"), columns: { id: true } });
  await Promise.all(admins.map((a) => notify(a.id, n)));
}
