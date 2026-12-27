import { z } from "zod";
import { PLATFORM_KEYS, type Platform } from "@/lib/domain";
import { body, route } from "@/server/http";
import { createDraft } from "@/server/services/admin";

const input = z.object({ platform: z.enum(PLATFORM_KEYS as [Platform, ...Platform[]]) });

export const POST = route(async ({ req, user }) => ({ id: (await createDraft((await body(req, input)).platform, user.id)).id }), { admin: true });
