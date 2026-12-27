import { body, route } from "@/server/http";
import { reviewChange, reviewSchema } from "@/server/services/admin";

export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  await reviewChange(params.id, user.id, await body(req, reviewSchema));
}, { admin: true });
