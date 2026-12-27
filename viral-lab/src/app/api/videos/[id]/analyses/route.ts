import { body, route } from "@/server/http";
import { analysisSettingsSchema, createAnalysis } from "@/server/services/analyses";

export const POST = route<{ id: string }>(async ({ req, user, params }) => ({ id: await createAnalysis(user.id, params.id, await body(req, analysisSettingsSchema)) }));
