import { route } from "@/server/http";
import { getOptimization } from "@/server/services/optimizations";

export const GET = route<{ id: string }>(({ user, params }) => getOptimization(user.id, params.id));
