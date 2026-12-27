import { body, route } from "@/server/http";
import { createSource, sourceSchema } from "@/server/services/admin";

export const POST = route(async ({ req }) => ({ id: (await createSource(await body(req, sourceSchema))).id }), { admin: true });
