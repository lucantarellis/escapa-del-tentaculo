import { route } from "@/server/http";
import { listNotifications, markAllRead } from "@/server/services/notifications";

export const GET = route(({ user }) => listNotifications(user.id));
/** Marca todo como leído. */
export const POST = route(({ user }) => markAllRead(user.id));
