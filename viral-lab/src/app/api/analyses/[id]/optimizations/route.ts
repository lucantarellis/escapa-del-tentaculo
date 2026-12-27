import { body, route } from "@/server/http";
import { createOptimization, optimizationSchema } from "@/server/services/optimizations";

export const POST = route<{ id: string }>(async ({ req, user, params }) => ({ id: await createOptimization(user.id, params.id, await body(req, optimizationSchema)) }));
