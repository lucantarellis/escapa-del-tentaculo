import { z } from "zod";
import { body, route } from "@/server/http";
import { createComparison } from "@/server/services/comparisons";

const input = z.object({ analysisAId: z.uuid({ error: "Elegí la versión A." }), analysisBId: z.uuid({ error: "Elegí la versión B." }) });

export const POST = route(async ({ req, user }) => ({ id: await createComparison(user.id, await body(req, input)) }));
