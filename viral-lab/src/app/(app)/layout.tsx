import { Shell } from "@/components/shell/shell";
import { PLANS } from "@/lib/plans";
import { requireUser } from "@/server/auth";
import { listNotifications } from "@/server/services/notifications";
import { usageSummary } from "@/server/services/usage";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [usage, notifications] = await Promise.all([usageSummary(user.id), listNotifications(user.id)]);
  return (
    <Shell user={{ name: user.name, email: user.email, role: user.role }} usage={{ planName: PLANS[usage.plan].name, used: usage.used, limit: usage.limit }}
      notifications={{ unread: notifications.unread, items: notifications.items.map(({ id, kind, title, body, href, readAt, createdAt }) => ({ id, kind, title, body, href, readAt, createdAt })) }}>
      {children}
    </Shell>
  );
}
