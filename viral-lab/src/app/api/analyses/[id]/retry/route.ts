import { route } from "@/server/http";
import { retryAnalysis } from "@/server/services/analyses";

export const POST = route<{ id: string }>(async ({ user, params }) => {
  await retryAnalysis(user.id, params.id);
});
