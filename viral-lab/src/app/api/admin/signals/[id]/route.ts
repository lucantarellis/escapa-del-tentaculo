import { z } from "zod";
import { body, route } from "@/server/http";
import { setSignalStatus } from "@/server/services/admin";

const input = z.object({ action: z.enum(["confirm", "obsolete"]) });

export const POST = route<{ id: string }>(async ({ req, params }) => {
  await setSignalStatus(params.id, (await body(req, input)).action);
}, { admin: true });
