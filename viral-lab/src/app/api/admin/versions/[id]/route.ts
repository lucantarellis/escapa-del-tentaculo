import { body, route } from "@/server/http";
import { deleteDraft, draftSchema, updateDraft } from "@/server/services/admin";

export const PATCH = route<{ id: string }>(async ({ req, params }) => {
  await updateDraft(params.id, await body(req, draftSchema));
}, { admin: true });
export const DELETE = route<{ id: string }>(({ params }) => deleteDraft(params.id), { admin: true });
