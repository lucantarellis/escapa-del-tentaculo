import { body, route } from "@/server/http";
import { saveTrend, trendSchema } from "@/server/services/admin";

export const POST = route(async ({ req }) => saveTrend(await body(req, trendSchema)), { admin: true });
