import { route } from "@/server/http";
import { activateVersion } from "@/server/services/admin";

export const POST = route<{ id: string }>(({ params }) => activateVersion(params.id), { admin: true });
