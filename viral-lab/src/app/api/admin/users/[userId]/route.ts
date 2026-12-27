import { z } from "zod";
import { body, route } from "@/server/http";
import { setPlan } from "@/server/services/admin";

const input = z.object({ plan: z.enum(["free", "pro", "business"]) });

export const PATCH = route<{ userId: string }>(async ({ req, params }) => {
  await setPlan(params.userId, (await body(req, input)).plan);
}, { admin: true });
