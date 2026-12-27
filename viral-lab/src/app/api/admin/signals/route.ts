import { body, route } from "@/server/http";
import { createSignal, signalSchema } from "@/server/services/admin";

export const POST = route(async ({ req }) => ({ id: (await createSignal(await body(req, signalSchema))).id }), { admin: true });
