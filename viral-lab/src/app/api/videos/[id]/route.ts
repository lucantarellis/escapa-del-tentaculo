import { z } from "zod";
import { body, route } from "@/server/http";
import { deleteVideo, renameVideo } from "@/server/services/videos";

const rename = z.object({ title: z.string().trim().min(1, "Poné un título.").max(140, "Usá hasta 140 caracteres.") });

export const PATCH = route<{ id: string }>(async ({ req, user, params }) => {
  await renameVideo(user.id, params.id, (await body(req, rename)).title);
});
export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  await deleteVideo(user.id, params.id);
});
