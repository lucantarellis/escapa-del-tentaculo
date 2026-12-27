import { body, csvSchema, route } from "@/server/http";
import { importTrends } from "@/server/services/admin";

export const POST = route(async ({ req }) => importTrends((await body(req, csvSchema)).csv), { admin: true });
