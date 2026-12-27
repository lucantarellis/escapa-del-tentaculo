import { z } from "zod";
import { body, route } from "@/server/http";
import { sourceSchema, updateSource } from "@/server/services/admin";

const input = sourceSchema.partial().extend({ enabled: z.boolean().optional() });

export const PATCH = route<{ id: string }>(async ({ req, params }) => {
  await updateSource(params.id, await body(req, input));
}, { admin: true });
