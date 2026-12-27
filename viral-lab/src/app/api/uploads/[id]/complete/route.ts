import { route } from "@/server/http";
import { completeUpload } from "@/server/services/videos";

export const POST = route<{ id: string }>(async ({ user, params }) => {
  await completeUpload(user.id, params.id);
});
