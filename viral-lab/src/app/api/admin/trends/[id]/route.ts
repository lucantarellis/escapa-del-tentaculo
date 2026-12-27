import { z } from "zod";
import { body, route } from "@/server/http";
import { setTrendStatus } from "@/server/services/admin";

const input = z.object({ status: z.enum(["active", "obsolete"]).optional(), reliability: z.enum(["official", "secondary", "observation", "hypothesis"]).optional() })
  .refine((v) => v.status || v.reliability, "No hay cambios para guardar.");

export const PATCH = route<{ id: string }>(async ({ req, params }) => {
  await setTrendStatus(params.id, await body(req, input));
}, { admin: true });
