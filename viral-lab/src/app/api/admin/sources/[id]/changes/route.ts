import { body, route } from "@/server/http";
import { addManualChange, manualChangeSchema } from "@/server/services/admin";

export const POST = route<{ id: string }>(async ({ req, params }) => {
  await addManualChange(params.id, await body(req, manualChangeSchema));
}, { admin: true });
