import { body, route } from "@/server/http";
import { createUpload, newUploadSchema } from "@/server/services/videos";

export const POST = route(async ({ req, user }) => createUpload(user.id, await body(req, newUploadSchema)));
